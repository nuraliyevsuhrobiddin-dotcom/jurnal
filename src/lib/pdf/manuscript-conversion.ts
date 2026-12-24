import { PDFDocument, rgb } from 'pdf-lib';
import JSZip from 'jszip';
import { isDocxArchive } from '@/lib/docx-validation';
import { parseDocxFile } from './docx-parser';
import { attachPublicationCover, embedJournalFonts, wrapPublicationText } from './generator';
import { drawBodyIdentity, embedPublicationSeal, publicationAccent, PUBLICATION_SOURCE_LAYOUT } from './publication-design';
import type { JournalSettings } from '@/types/journal';
import { policyIds } from '@/types/policies';
import { getPolicyDocument } from '@/lib/policies';
import type { Article } from '@/types/journal';
import sharp from 'sharp';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { publicationStandard } from '@/lib/manuscript-standard';

export class ManuscriptFileError extends Error {}

/** Retain common Word equations as unambiguous linear mathematical notation. */
export function linearizeWordEquations(xml: string) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const mathNS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
  const wordNS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  type MathNode = Element;
  function expression(node: MathNode): string {
    const children = Array.from(node.childNodes).filter(child => child.nodeType === 1) as MathNode[];
    const part = (name: string) => children.filter(child => child.localName === name).map(expression).join('');
    if (node.localName === 't') return node.textContent || '';
    if (node.localName?.endsWith('Pr')) return '';
    switch (node.localName) {
      case 'f': return `(${part('num')})/(${part('den')})`;
      case 'sSup': return `${part('e')}^(${part('sup')})`;
      case 'sSub': return `${part('e')}_(${part('sub')})`;
      case 'sSubSup': return `${part('e')}_(${part('sub')})^(${part('sup')})`;
      case 'rad': return part('deg') ? `root(${part('deg')}, ${part('e')})` : `sqrt(${part('e')})`;
      case 'd': {
        const props = children.find(child => child.localName === 'dPr');
        const character = (name: string, fallback: string) => props?.getElementsByTagNameNS(mathNS, name)[0]?.getAttributeNS(mathNS, 'val') ?? fallback;
        return character('begChr', '(') + children.filter(child => child.localName === 'e').map(expression).join(character('sepChr', '|')) + character('endChr', ')');
      }
      case 'acc': case 'bar': case 'groupChr': case 'borderBox': case 'box': case 'nary': case 'm': case 'limLow': case 'limUpp':
        throw new ManuscriptFileError('Murakkab Word formulasi topildi. Formulani oddiy matematik yozuvga aylantiring yoki PDF yuklang.');
      default:
        if (node.namespaceURI === mathNS && !['oMath', 'r', 'e', 'num', 'den', 'sup', 'sub', 'deg', 'fName', 'func'].includes(node.localName || '')) {
          throw new ManuscriptFileError('Bu Word formulasi hali qo‘llab-quvvatlanmaydi. Formulani oddiy matematik yozuvga aylantiring yoki PDF yuklang.');
        }
        return children.map(expression).join('');
    }
  }
  for (const math of Array.from(doc.getElementsByTagNameNS(mathNS, 'oMath'))) {
    const run = doc.createElementNS(wordNS, 'w:r');
    const text = doc.createElementNS(wordNS, 'w:t');
    text.appendChild(doc.createTextNode(expression(math)));
    run.appendChild(text);
    math.parentNode!.replaceChild(run, math);
  }
  for (const paragraph of Array.from(doc.getElementsByTagNameNS(mathNS, 'oMathPara'))) {
    const replacement = doc.createElementNS(wordNS, 'w:p');
    for (const child of Array.from(paragraph.childNodes)) {
      if (child.nodeType === 1 && (child as MathNode).namespaceURI === wordNS) replacement.appendChild(child);
    }
    paragraph.parentNode!.replaceChild(replacement, paragraph);
  }
  return new XMLSerializer().serializeToString(doc);
}

type ManuscriptRun = { text: string; bold: boolean; script?: 'sup' | 'sub' };
type ManuscriptCell = { text: string; span: number; isHeader?: boolean; isBold?: boolean; mergedFromAbove?: boolean };
type ManuscriptBlock = { tag: string; runs: ManuscriptRun[]; image?: string; cells?: ManuscriptCell[]; tableId?: number };

function decodeHtml(value: string) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (entity, key: string) => {
    const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
    if (key[0] !== '#') return named[key.toLowerCase()] || entity;
    const code = key[1]?.toLowerCase() === 'x' ? Number.parseInt(key.slice(2), 16) : Number.parseInt(key.slice(1), 10);
    try { return Number.isFinite(code) ? String.fromCodePoint(code) : entity; } catch { return entity; }
  });
}

export function manuscriptBlocks(html: string): ManuscriptBlock[] {
  const blocks: ManuscriptBlock[] = [];
  const tables: ManuscriptBlock[][] = [];
  html = html.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, table => {
    if (/<(?:img|table)\b/i.test(table.replace(/^<table\b[^>]*>/i, ''))) {
      throw new ManuscriptFileError('Ichma-ich jadval yoki jadval ichidagi rasmni avtomatik joylashtirish imkoni bo‘lmadi. Jadvalni soddalashtiring yoki PDF yuklang.');
    }
    const tableId = tables.length;
    const activeRowSpans: number[] = [];
    const rows: ManuscriptBlock[] = [];
    for (const row of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells: ManuscriptCell[] = [];
      let col = 0;
      const fillMerged = () => {
        while (col < activeRowSpans.length && activeRowSpans[col] > 0) {
          cells.push({ text: '', span: 1, mergedFromAbove: true });
          activeRowSpans[col] -= 1;
          col += 1;
        }
      };
      for (const cell of row[1].matchAll(/<(t[dh])\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)) {
        fillMerged();
        const isBold = /^<(?:p|div)\b[^>]*>\s*<(?:strong|b)\b[^>]*>[\s\S]*?<\/(?:strong|b)>\s*<\/(?:p|div)>$|^<(?:strong|b)\b[^>]*>[\s\S]*?<\/(?:strong|b)>$/i.test(cell[3].trim());
        const isHeader = cell[1].toLowerCase() === 'th';
        const span = Math.max(1, Number(cell[2].match(/\bcolspan\s*=\s*["']?(\d+)/i)?.[1] || 1));
        const rowSpan = Math.max(1, Number(cell[2].match(/\browspan\s*=\s*["']?(\d+)/i)?.[1] || 1));
        const text = decodeHtml(cell[3].replace(/<\/(?:p|li)>|<br\s*\/?\s*>/gi, '\n').replace(/<[^>]*>/g, '')).replace(/[ \t]+/g, ' ').trim();
        cells.push({ text, span, isHeader, isBold });
        if (rowSpan > 1) {
          for (let offset = 0; offset < span; offset++) {
            activeRowSpans[col + offset] = Math.max(activeRowSpans[col + offset] || 0, rowSpan - 1);
          }
        }
        col += span;
      }
      fillMerged();
      if (cells.length) rows.push({ tag: 'tr', runs: [], cells, tableId });
    }
    tables.push(rows);
    return `<agm-table data-index="${tableId}"/>`;
  });
  let current: ManuscriptBlock | null = null;
  let bold = false;
  let script: ManuscriptRun['script'];
  let listMode: 'ol' | 'ul' | null = null;
  let listIndex = 1;
  const flush = () => {
    if (!current) return;
    const runs = current.runs.map(run => ({ ...run, text: run.text.replace(/\s+/g, ' ') }));
    if (runs.some(run => run.text.trim())) blocks.push({ tag: current.tag, runs });
    current = null;
  };
  const tokens = /<\/?([a-z][a-z\d-]*)\b[^>]*>|([^<]+)/gi;
  for (const match of html.matchAll(tokens)) {
    const tag = match[1]?.toLowerCase();
    if (!tag) {
      if (current && match[2]) {
        const text = decodeHtml(match[2]);
        const previous = current.runs.at(-1);
        if (previous?.bold === bold && previous.script === script) previous.text += text;
        else current.runs.push({ text, bold, ...(script ? { script } : {}) });
      }
      continue;
    }
    const closing = match[0].startsWith('</');
    if (tag === 'agm-table') { flush(); blocks.push(...tables[Number(match[0].match(/data-index="(\d+)"/)?.[1])]); continue; }
    if (tag === 'img') {
      const src = match[0].match(/\bsrc="([^"]+)"/i)?.[1];
      if (!src?.startsWith('data:image/')) throw new ManuscriptFileError('Word rasmi o‘qilmadi. Rasmni hujjat ichiga joylang.');
      const paragraphTag: string = current?.tag || 'p';
      flush(); blocks.push({ tag: 'img', runs: [], image: src });
      current = { tag: paragraphTag, runs: [] };
      continue;
    }
    if (tag === 'sup' || tag === 'sub') { script = closing ? undefined : tag; continue; }
    if (['strong', 'b'].includes(tag)) { bold = !closing; continue; }
    if (tag === 'ol' || tag === 'ul') {
      if (closing) listMode = null;
      else { flush(); listMode = tag; listIndex = 1; }
      continue;
    }
    if (['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li'].includes(tag)) {
      if (tag === 'p' && current?.tag === 'li') continue;
      if (closing) flush();
      else {
        flush(); current = { tag, runs: [] };
        if (tag === 'li') current.runs.push({ text: listMode === 'ol' ? `${listIndex++}. ` : '• ', bold: true });
      }
    } else if (tag === 'br' && current) current.runs.push({ text: ' ', bold });
  }
  flush();
  return blocks;
}

export function manuscriptBodyBlocks(blocks: ManuscriptBlock[], article?: Article) {
  if (!article) return blocks;
  const textOf = (block: ManuscriptBlock) => block.runs.map(run => run.text).join('').replace(/\s+/g, ' ').trim();
  const normalized = (value: string) => value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const canonicalName = (value: string) => normalized(value).replace(/\b(?:o\s*g\s*(?:li|il)|u\s*g\s*li|qizi|kizi)\b/g, '').replace(/\s+/g, ' ').trim();

  // Remove metadata reproduced on the cover (title, authors, affiliation, email,
  // country, abstract, keywords, UDC). Research headings and body text must be retained.
  const labels = /^(?:abstract|summary|keywords?|key\s*words|index\s*terms?|corresponding\s*author|authors?|affiliations?|annotatsiya|аннотация|ключевые\s*слова|kalit\s*so[‘’ʻʼ'`]?zlar|mas['’ʻʼ`]?ul\s*muallif|ish\s*joyi|tashkilot|muallif(?:lar)?)\s*[:：.\-–—]?\s*/i;

  const countryVariants = (country?: string) => {
    if (!country) return [];
    const n = normalized(country);
    return /\b[uo]zbek/i.test(n) ? ['ozbekiston', 'uzbekiston', 'uzbekistan', 'узбекистан', 'ўзбекистон', 'o zbekiston'] : [n];
  };

  const metadata = new Set([
    article.title_en, article.title_uz, article.title_ru,
    article.abstract_en, article.abstract_uz, article.abstract_ru,
    ...(article.authors || []).flatMap(author => [author.full_name, author.affiliation, author.email, author.orcid, author.country, ...countryVariants(author.country)]),
    ...(article.keywords_en || []), ...(article.keywords_uz || []), ...(article.keywords_ru || []),
    article.keywords_en?.join(' '), article.keywords_uz?.join(' '), article.keywords_ru?.join(' '),
    article.keywords_en?.join(', '), article.keywords_uz?.join(', '), article.keywords_ru?.join(', '),
    'annotatsiya', 'abstract', 'аннотация', 'резюме', 'summary',
    'kalit so‘zlar', 'kalit sozlar', 'keywords', 'ключевые слова',
    'ozbekiston', 'uzbekiston', 'uzbekistan', 'o zbekiston'
  ].filter(Boolean).map(value => normalized(String(value))));

  const authorCanonicals = new Set(
    (article.authors || []).map(a => canonicalName(a.full_name)).filter(Boolean)
  );

  function isMetadata(text: string): boolean {
    if (!text) return true;
    const norm = normalized(text);
    const withoutLabel = normalized(text.replace(labels, ''));
    if (metadata.has(norm) || metadata.has(withoutLabel)) return true;
    if (authorCanonicals.has(canonicalName(text))) return true;
    if (/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(text.replace(labels, '').trim())) return true;
    if (/^(?:uo[‘'ʻʼ`]?k|удк|udc|bbk|ббк|jel|pacs|doi)\b/i.test(text)) return true;
    const subParts = text.split(/[,;]/).map(p => normalized(p)).filter(Boolean);
    if (subParts.length > 1 && subParts.every(p => metadata.has(p) || authorCanonicals.has(canonicalName(p)))) return true;
    if (labels.test(text)) {
      const stripped = text.replace(labels, '');
      const parts = stripped.split(/[,;]/).map(p => normalized(p)).filter(Boolean);
      if (parts.length > 0 && parts.some(p => metadata.has(p))) return true;
    }
    return false;
  }

  // Check if there is an explicit keywords block or main body heading within the first 25 blocks
  const keywordsPattern = /^(?:kalit\s*so[‘'ʻʼ`]?zlar|keywords?|ключевые\s*слова)\s*[:：.\-–—]?/i;
  const bodyHeadingPattern = /^(?:(?:\d+|[IVXLCDM]+)[\.\) -]\s*(?:kirish|введение|introduction|umumiy|asosiy|tadqiqot|metod|material|tahlil|results|methods|literature)|kirish|введение|introduction)\b/i;

  let keywordsIdx = -1;
  let bodyHeadingIdx = -1;
  const limit = Math.min(blocks.length, 25);

  for (let i = 0; i < limit; i++) {
    const text = textOf(blocks[i]);
    if (keywordsPattern.test(text)) {
      keywordsIdx = i;
    }
    if (bodyHeadingPattern.test(text)) {
      bodyHeadingIdx = i;
      break;
    }
  }

  // If a numbered body heading (like "1. Kirish") was found within the front-matter:
  if (bodyHeadingIdx > 0 && (keywordsIdx !== -1 || bodyHeadingIdx <= 15)) {
    return blocks.slice(bodyHeadingIdx);
  }

  // If keywords block was found:
  if (keywordsIdx !== -1 && keywordsIdx < blocks.length - 1) {
    return blocks.slice(keywordsIdx + 1);
  }
  let start = 0;
  while (start < Math.min(blocks.length, 30)) {
    const block = blocks[start];
    if (block.image || block.cells) break;
    const value = textOf(block);
    if (isMetadata(value)) start++;
    else break;
  }
  return blocks.slice(start);
}

export function publicationBodyPageCount(doc: PDFDocument) {
  const marker = doc.getKeywords()?.match(/(?:^|\s)AGM_BODY_PAGES:(\d+)(?:\s|$)/)?.[1];
  const count = marker ? Number(marker) : doc.getPageCount();
  return Number.isSafeInteger(count) && count > 0 && count <= doc.getPageCount() ? count : doc.getPageCount();
}

async function typesetDocx(html: string, settings: JournalSettings, article?: Article) {
  const pdf = await PDFDocument.create();
  const { fontRegular, fontBold } = await embedJournalFonts(pdf);
  const seal = article ? await embedPublicationSeal(pdf) : null;
  const W = 595.28, H = 841.89, M = publicationStandard.marginMm / 25.4 * 72;
  const top = H - M - 8, bottom = M + 4;
  const articleId = article ? `AGM-${article.id.replace(/-/g, '').slice(0, 8).toUpperCase()}` : '';
  let page = pdf.addPage([W, H]);
  let y = top;
  function frame() {
    if (article) return; // The shared publication identity is drawn after pagination.
    const journal = settings.journal_name.toUpperCase();
    const journalSize = Math.min(9, (W - M * 2 - 105) / Math.max(fontBold.widthOfTextAtSize(journal, 1), 1));
    page.drawText(journal, { x: M, y: H - 32, size: journalSize, font: fontBold, color: rgb(0.063, 0.169, 0.247) });
    if (articleId) page.drawText(articleId, { x: W - M - 88, y: H - 32, size: 7.5, font: fontRegular, color: rgb(0.35, 0.41, 0.46) });
    page.drawLine({ start: { x: M, y: H - 42 }, end: { x: W - M, y: H - 42 }, thickness: 0.8, color: rgb(0.05, 0.38, 0.39) });
  }
  function nextPage() { page = pdf.addPage([W, H]); frame(); y = top; }
  function drawBlock(block: ManuscriptBlock, index: number) {
    const isHeadingTag = /^h[1-6]$/.test(block.tag);
    const isHeadingParagraph = block.tag === 'p' && block.runs.length > 0
      && block.runs.every(r => r.bold || !r.text.trim())
      && /^(?:(?:\d+|[IVXLCDM]+)[\.\) -]|kirish|введение|introduction|xulosa|adabiyotlar|list of references|natijalar|results?|muhokama|discussion|methods?|metod|tadqiqot|manbalar|references|declarations|acknowledg|conclusions?|tahlil)/i.test(block.runs.map(r => r.text).join('').trim());
    const heading = isHeadingTag || isHeadingParagraph;
    const firstTitle = !article && index === 0 && block.tag === 'p';
    const size = firstTitle ? 17 : block.tag === 'h1' ? 15 : (block.tag === 'h2' || isHeadingParagraph) ? 13 : publicationStandard.fontSize;
    const lineHeight = firstTitle ? 22 : size * publicationStandard.lineSpacing;
    // Prevent orphaned headings by ensuring space for heading plus at least 2 text lines
    if (heading && y - lineHeight * 5 < bottom) nextPage();
    let headingBarDrawn = false;
    const blockRuns = block.runs;
    const indent = !heading && !firstTitle && block.tag === 'p' ? publicationStandard.firstLineMm / 25.4 * 72 : 0;
    let firstLine = true;
    const maxWidth = () => W - M * 2 - (firstLine ? indent : 0);
    let lineRuns: ManuscriptRun[] = [];
    let lineWidth = 0;
    const flushLine = (isParagraphEnd = false) => {
      if (!lineRuns.length) return;
      if (y - lineHeight < bottom) nextPage();
      if (heading && article && !headingBarDrawn) {
        page.drawRectangle({ x: M - 10, y: y - 3, width: 3, height: size + 3, color: publicationAccent(article) });
        headingBarDrawn = true;
      }
      const alignCenter = firstTitle;
      const currentMaxWidth = maxWidth();
      const currentIndent = firstLine ? indent : 0;

      // Full justification: align both left and right margins for standard body paragraphs
      const shouldJustify = !heading && !firstTitle && !isParagraphEnd && block.tag === 'p';
      const spaceCount = lineRuns.filter(r => r.text === ' ').length;
      const remainingWidth = currentMaxWidth - lineWidth;
      const canJustify = shouldJustify && spaceCount > 0 && remainingWidth > 0 && remainingWidth <= spaceCount * size * 0.85;
      const extraPerSpace = canJustify ? remainingWidth / spaceCount : 0;

      let x = alignCenter ? (W - lineWidth) / 2 : M + currentIndent;
      for (const run of lineRuns) {
        const font = run.bold || heading || firstTitle ? fontBold : fontRegular;
        const runSize = run.script ? size * 0.7 : size;
        if (run.text === ' ') {
          x += font.widthOfTextAtSize(' ', size) + extraPerSpace;
          continue;
        }
        page.drawText(run.text, {
          x,
          y: y + (run.script === 'sup' ? size * 0.35 : run.script === 'sub' ? -size * 0.2 : 0),
          size: runSize,
          font,
          color: heading || firstTitle ? rgb(0.063, 0.169, 0.247) : rgb(0.13, 0.17, 0.2),
        });
        x += font.widthOfTextAtSize(run.text, runSize);
      }
      y -= lineHeight;
      firstLine = false;
      lineRuns = []; lineWidth = 0;
    };
    for (const run of blockRuns) {
      const parts = run.text.match(/\s+|\S+/g) || [];
      const runSize = run.script ? size * 0.7 : size;
      for (const part of parts) {
        if (/^\s+$/.test(part)) {
          if (lineRuns.length) {
            const font = run.bold || heading || firstTitle ? fontBold : fontRegular;
            lineRuns.push({ text: ' ', bold: run.bold || heading || firstTitle });
            lineWidth += font.widthOfTextAtSize(' ', size);
          }
          continue;
        }
        const font = run.bold || heading || firstTitle ? fontBold : fontRegular;
        const wordWidth = font.widthOfTextAtSize(part, runSize);
        if (lineWidth + wordWidth > maxWidth() && lineRuns.length) {
          if (lineRuns.at(-1)?.text === ' ') { lineRuns.pop(); lineWidth -= font.widthOfTextAtSize(' ', size); }
          flushLine(false);
        }
        if (wordWidth <= maxWidth()) {
          lineRuns.push({ ...run, text: part, bold: run.bold || heading || firstTitle }); lineWidth += wordWidth;
        } else {
          for (const char of part) {
            const charWidth = font.widthOfTextAtSize(char, runSize);
            if (lineWidth + charWidth > maxWidth() && lineRuns.length) flushLine(false);
            lineRuns.push({ ...run, text: char, bold: run.bold || heading || firstTitle }); lineWidth += charWidth;
          }
        }
      }
    }
    flushLine(true);
    y -= firstTitle ? 10 : heading ? 8 : 6;
  }
  frame();
  const blocks = manuscriptBodyBlocks(manuscriptBlocks(html), article);
  if (!blocks.length) throw new ManuscriptFileError('DOCX ichida o‘qiladigan maqola matni topilmadi.');
  const computeTableWidths = (rows: ManuscriptBlock[], totalWidth: number, fontSize: number, padX: number) => {
    const colCount = Math.max(1, ...rows.map(row => (row.cells || []).reduce((sum, cell) => sum + cell.span, 0)));
    if (colCount === 1) return [totalWidth];
    const desired = new Array<number>(colCount).fill(0);
    const minColWidth = Math.min(28, totalWidth / colCount);
    for (const row of rows) {
      let col = 0;
      for (const cell of row.cells || []) {
        if (cell.span === 1 && cell.text) {
          const textLines = cell.text.replace(/\r/g, '').split('\n');
          const longestLine = Math.max(...textLines.map(line => fontRegular.widthOfTextAtSize(line, fontSize)), 0);
          desired[col] = Math.max(desired[col], Math.min(totalWidth * 0.55, longestLine + padX * 2 + 2));
        }
        col += cell.span;
      }
    }
    const weights = desired.map(w => Math.max(Math.pow(minColWidth, 0.72), Math.pow(Math.max(w, minColWidth), 0.72)));
    const weightSum = weights.reduce((a, b) => a + b, 0);
    let widths = weights.map(weight => (weight / weightSum) * totalWidth);
    // Guarantee every column stays at least minColWidth so text never overlaps or wraps to 0 width.
    const deficit = widths.reduce((sum, w) => sum + Math.max(0, minColWidth - w), 0);
    if (deficit > 0) {
      widths = widths.map(w => Math.max(minColWidth, w));
      const excessTotal = widths.reduce((sum, w) => sum + Math.max(0, w - minColWidth), 0);
      if (excessTotal > 0) {
        widths = widths.map(w => w > minColWidth ? w - deficit * ((w - minColWidth) / excessTotal) : w);
      }
    }
    return widths;
  };
  const drawTable = (rows: ManuscriptBlock[]) => {
    const contentWidth = W - M * 2;
    const colCount = Math.max(1, ...rows.map(row => (row.cells || []).reduce((sum, cell) => sum + cell.span, 0)));
    const fontSize = colCount <= 4 ? 9 : colCount <= 6 ? 8 : colCount <= 8 ? 7 : 6.2;
    const lineHeight = colCount <= 4 ? 12.5 : colCount <= 6 ? 11.2 : colCount <= 8 ? 9.8 : 8.8;
    const padX = colCount <= 4 ? 5 : colCount <= 6 ? 4 : colCount <= 8 ? 3 : 2.5;
    const padY = colCount <= 4 ? 5 : colCount <= 6 ? 4 : 3.5;
    const colWidths = computeTableWidths(rows, contentWidth, fontSize, padX);
    const borderColor = rgb(0.55, 0.63, 0.65);
    const headerFill = rgb(0.92, 0.96, 0.96);
    const textColor = rgb(0.13, 0.17, 0.2);

    const drawRow = (row: ManuscriptBlock, isHeaderRow: boolean, forceTopBorder: boolean): boolean => {
      const cells = row.cells || [];
      if (!cells.length) return false;
      let col = 0;
      const cellSpecs = cells.map(cell => {
        const x = M + colWidths.slice(0, col).reduce((a, b) => a + b, 0);
        const width = colWidths.slice(col, col + cell.span).reduce((a, b) => a + b, 0);
        const font = isHeaderRow || cell.isHeader || cell.isBold ? fontBold : fontRegular;
        const innerWidth = Math.max(fontSize, width - padX * 2);
        const lines = cell.text ? wrapPublicationText(cell.text, innerWidth, fontSize, font) : [''];
        col += cell.span;
        return { cell, x, width, font, lines };
      });
      const count = Math.max(1, ...cellSpecs.map(spec => spec.lines.length));
      const fullHeight = count * lineHeight + padY * 2;
      let pageBroken = false;
      // Keep short rows together on one page instead of splitting them mid-cell.
      if (y - fullHeight < bottom && fullHeight <= (top - bottom) * 0.45) {
        nextPage();
        pageBroken = true;
      }
      let offset = 0;
      while (offset < count) {
        const minSliceHeight = lineHeight + padY * 2;
        if (y - minSliceHeight < bottom) {
          nextPage();
          pageBroken = true;
        }
        const maxTake = Math.max(1, Math.floor((y - bottom - padY * 2) / lineHeight));
        const take = Math.min(count - offset, maxTake);
        const height = take * lineHeight + padY * 2;
        for (const spec of cellSpecs) {
          if (isHeaderRow || spec.cell.isHeader) {
            page.drawRectangle({ x: spec.x, y: y - height, width: spec.width, height, color: headerFill });
          }
          // Left, right and bottom borders always; skip top border for vertical rowspan continuations unless on a new page.
          page.drawLine({ start: { x: spec.x, y }, end: { x: spec.x, y: y - height }, thickness: 0.5, color: borderColor });
          page.drawLine({ start: { x: spec.x + spec.width, y }, end: { x: spec.x + spec.width, y: y - height }, thickness: 0.5, color: borderColor });
          if (offset + take >= count) {
            page.drawLine({ start: { x: spec.x, y: y - height }, end: { x: spec.x + spec.width, y: y - height }, thickness: 0.5, color: borderColor });
          }
          if (offset === 0 && (!spec.cell.mergedFromAbove || forceTopBorder || pageBroken)) {
            page.drawLine({ start: { x: spec.x, y }, end: { x: spec.x + spec.width, y }, thickness: isHeaderRow ? 0.8 : 0.5, color: isHeaderRow ? rgb(0.063, 0.169, 0.247) : borderColor });
          }
          spec.lines.slice(offset, offset + take).forEach((line, lineIndex) => {
            if (!line) return;
            page.drawText(line, {
              x: spec.x + padX,
              y: y - padY - fontSize * 0.85 - lineIndex * lineHeight,
              size: fontSize,
              font: spec.font,
              color: isHeaderRow || spec.cell.isHeader ? rgb(0.063, 0.169, 0.247) : textColor,
            });
          });
        }
        y -= height;
        offset += take;
        if (offset < count) {
          nextPage();
          pageBroken = true;
        }
      }
      return pageBroken;
    };

    const headerIsExplicit = Boolean(
      rows[0]?.cells?.length
      && rows[0].cells.some(cell => cell.text.trim())
      && (rows[0].cells.every(cell => cell.isHeader || !cell.text.trim())
        || rows[0].cells.every(cell => cell.isBold || !cell.text.trim()))
    );
    // Ensure a crisp visual gap above the table without crowding the caption.
    y -= 2;
    rows.forEach((row, rowIndex) => {
      const isHeaderRow = headerIsExplicit && rowIndex === 0;
      const fullHeightEstimate = (() => {
        const c = row.cells || [];
        let col = 0;
        const maxLines = Math.max(1, ...c.map(cell => {
          const w = colWidths.slice(col, col + cell.span).reduce((a, b) => a + b, 0);
          col += cell.span;
          const font = isHeaderRow || cell.isHeader || cell.isBold ? fontBold : fontRegular;
          return cell.text ? wrapPublicationText(cell.text, Math.max(fontSize, w - padX * 2), fontSize, font).length : 1;
        }));
        return maxLines * lineHeight + padY * 2;
      })();
      if (rowIndex > 0 && headerIsExplicit && y - fullHeightEstimate < bottom) {
        nextPage();
        drawRow(rows[0], true, true);
      }
      drawRow(row, isHeaderRow, rowIndex === 0);
    });
    // Advance well below the table's bottom border so the next line's ascenders never touch or overlap it.
    y -= 22;
  };
  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index];
    if (block.image) {
      const base64 = block.image.match(/^data:image\/[^;]+;base64,([\s\S]+)$/)?.[1];
      if (!base64) throw new ManuscriptFileError('Word rasmi o‘qilmadi.');
      const image = await pdf.embedPng(await sharp(Buffer.from(base64, 'base64'), { limitInputPixels: 25000000 }).rotate().png().toBuffer());
      const dimensions = image.scaleToFit(W - M * 2, top - bottom - 16);
      if (y - dimensions.height < bottom) nextPage();
      page.drawImage(image, { x: (W - dimensions.width) / 2, y: y - dimensions.height, ...dimensions });
      y -= dimensions.height + 12;
    } else if (block.cells?.length) {
      const tableRows: ManuscriptBlock[] = [block];
      while (index + 1 < blocks.length && blocks[index + 1].cells?.length && blocks[index + 1].tableId === block.tableId) {
        tableRows.push(blocks[++index]);
      }
      drawTable(tableRows);
    } else drawBlock(block, index);
  }
  pdf.getPages().forEach((sheet, index) => {
    if (article) {
      drawBodyIdentity(sheet, article, settings.journal_name, { fontRegular, fontBold }, index, pdf.getPageCount());
      if (seal) sheet.drawImage(seal, { x: 32, y: H - 36, width: 18, height: 18 });
      return;
    }
    sheet.drawLine({ start: { x: M, y: 48 }, end: { x: W - M, y: 48 }, thickness: 0.5, color: rgb(0.35, 0.41, 0.46) });
    const footer = articleId ? `${settings.journal_name}  |  ${articleId}` : settings.journal_name;
    const footerSize = Math.min(7, (W - M * 2 - 130) / Math.max(fontRegular.widthOfTextAtSize(footer, 1), 1));
    sheet.drawText(footer, { x: M, y: 31, size: footerSize, font: fontRegular, color: rgb(0.35, 0.41, 0.46) });
    const number = `${index + 1} / ${pdf.getPageCount()}`;
    sheet.drawText(number, { x: W - M - fontRegular.widthOfTextAtSize(number, 7), y: 31, size: 7, font: fontRegular, color: rgb(0.35, 0.41, 0.46) });
  });
  if (article) {
    const title = (article.original_language === 'en' ? article.title_en : article.original_language === 'ru' ? article.title_ru : article.title_uz) || article.title_uz;
    pdf.setTitle(title);
    pdf.setAuthor((article.authors || []).map(author => author.full_name).join(', '));
    pdf.setSubject(article.doi ? `https://doi.org/${article.doi}` : settings.journal_name);
  }
  pdf.setCreator(settings.journal_name);
  pdf.setKeywords(['AGM_FULL_ARTICLE_V2', PUBLICATION_SOURCE_LAYOUT, `AGM_BODY_PAGES:${pdf.getPageCount()}`, `AGM_BODY_FIRST:${article?.page_first || 1}`]);
  if (!article) return pdf.save();
  return attachPublicationCover(article, settings, await pdf.save());
}

export function assertNotJournalDocument(doc: PDFDocument, settings: JournalSettings) {
  const title = doc.getTitle()?.trim();
  if (doc.getKeywords()?.includes('AGM_FULL_ARTICLE_V2')) throw new ManuscriptFileError('Bu jurnal uchun tayyorlangan PDF. Ramka takrorlanmasligi uchun asl PDF yoki DOCX qo‘lyozmani yuklang.');
  if (doc.getKeywords()?.includes('AGM_METADATA_ONLY')) throw new ManuscriptFileError('Bu faqat annotatsiya varag‘i. To‘liq maqola faylini tanlang.');
  const titles = ['Publication policies handbook', 'Nashr siyosatlari to‘plami', 'Редакционные политики'];
  for (const lang of ['en', 'uz', 'ru'] as const) for (const id of policyIds) titles.push(getPolicyDocument(id, lang, settings).title);
  if (title && titles.includes(title) && doc.getCreator() === settings.journal_name) throw new ManuscriptFileError('Jurnal qo‘llanmasi tanlangan. Ilmiy maqolaning o‘z PDF yoki DOCX faylini yuklang.');
}

export async function manuscriptToPdf(bytes: Uint8Array, extension: string, settings: JournalSettings, article?: Article): Promise<Uint8Array> {
  if (extension === 'pdf') {
    let doc: PDFDocument;
    try { doc = await PDFDocument.load(bytes); } catch { throw new ManuscriptFileError('PDF o‘qilmadi. Buzilmagan, parolsiz PDF faylini tanlang.'); }
    if (!doc.getPageCount()) throw new ManuscriptFileError('PDF sahifalari bo‘sh.');
    assertNotJournalDocument(doc, settings);
    return bytes;
  }
  if (extension !== 'docx' || !isDocxArchive(bytes)) throw new ManuscriptFileError('To‘liq maqolani PDF yoki DOCX formatida tanlang.');
  const zip = await JSZip.loadAsync(bytes);
  const xml = await zip.file('word/document.xml')?.async('string') || '';
  // Embedded objects and legacy Symbol fonts need a full office rendering engine.
  if (/<w:(?:pict|object|sym|txbxContent)\b/.test(xml)) {
    throw new ManuscriptFileError('Bu DOCX’da eski Word obyekti yoki maxsus Symbol belgisi bor. Word’dan PDF sifatida saqlang yoki obyektni oddiy matn/rasmga aylantiring.');
  }
  let input = bytes;
  if (/<m:oMath\b/.test(xml)) {
    zip.file('word/document.xml', linearizeWordEquations(xml));
    input = await zip.generateAsync({ type: 'uint8array' });
  }
  const parsed = await parseDocxFile(Buffer.from(input));
  if (!parsed.success || !parsed.rawText.trim()) throw new ManuscriptFileError('DOCX ichida o‘qiladigan maqola matni topilmadi.');
  if (parsed.warnings.some(w => /unrecogn|unsupported|ignored/i.test(w))) throw new ManuscriptFileError('DOCX’dagi ayrim qismlarni xavfsiz o‘girish imkoni yo‘q. Word’dan PDF qilib yuklang.');
  return typesetDocx(parsed.htmlContent, settings, article);
}
