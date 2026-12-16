import { PDFDocument, PDFFont, PDFImage, PDFPage, rgb, type RGB } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Certificate, JournalSettings } from '@/types/journal';
import { isValidIssn } from '@/lib/identifiers';
import { certificateServices, certificateServicesNote } from './certificate-services';
import { generateQrPngBuffer } from './qr';

// A4 landscape. A certificate is always one sheet: long names and titles are
// set smaller, and only a title still too long at the smallest size is
// shortened. The online registry behind the QR code shows the full record.
const W = 841.89, H = 595.28;
const navy = rgb(0.067, 0.153, 0.243), teal = rgb(0.05, 0.36, 0.38), muted = rgb(0.34, 0.38, 0.43);
const gold = rgb(0.71, 0.57, 0.31), goldSoft = rgb(0.83, 0.73, 0.52), paper = rgb(0.995, 0.989, 0.972);
const BODY_TOP = 390, BODY_BOTTOM = 180, BODY_WIDTH = 600;

export interface Fonts { sans: PDFFont; sansBold: PDFFont; serifBold: PDFFont; serifItalic: PDFFont }

export async function embedCertificateFonts(doc: PDFDocument): Promise<Fonts> {
  doc.registerFontkit(fontkit);
  const font = (name: string) => readFile(path.join(process.cwd(), 'public/fonts', name)).then(bytes => doc.embedFont(bytes, { subset: true }));
  const [sans, sansBold, serifBold, serifItalic] = await Promise.all(
    ['NotoSans-Regular.ttf', 'NotoSans-Bold.ttf', 'NotoSerif-Bold.ttf', 'NotoSerif-Italic.ttf'].map(font),
  );
  return { sans, sansBold, serifBold, serifItalic };
}

const clean = (value: string) => value.replace(/\s+/g, ' ').trim();

/** "2026-02-15" → "15 February 2026"; any other value is printed as given. */
export function certificateDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return clean(value);
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/**
 * The English name from a tagline written "Uzbek | English", or a tagline that
 * is plainly English. Uzbek can be pure ASCII, so position decides, not letters.
 */
export function englishTagline(tagline?: string) {
  const parts = (tagline || '').split('|').map(part => part.trim()).filter(Boolean);
  const candidate = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  const english = candidate && /^[\x20-\x7E]+$/.test(candidate) && /\b(journal|science|scientific|research|review|studies)\b/i.test(candidate);
  return english ? candidate : 'Open Access Scientific Journal';
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of clean(text).split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
    if (line) lines.push(line);
    line = '';
    for (const char of word) {
      if (line && font.widthOfTextAtSize(line + char, size) > width) { lines.push(line); line = ''; }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** At most `count` lines; when text is cut, the last line ends with "…" plus `closing`. */
function limit(lines: string[], count: number, font: PDFFont, size: number, width: number, closing = '') {
  if (lines.length <= count) return lines;
  const kept = lines.slice(0, count);
  let last = kept[count - 1];
  const fits = () => font.widthOfTextAtSize(`${last}…${closing}`, size) <= width;
  while (!fits() && last.includes(' ')) last = last.slice(0, last.lastIndexOf(' '));
  while (!fits() && last) last = last.slice(0, -1);
  kept[count - 1] = `${last.trimEnd().replace(/[\s,.;:–—-]+$/, '')}…${closing}`;
  return kept;
}

function centered(page: PDFPage, text: string, y: number, size: number, font: PDFFont, color: RGB) {
  page.drawText(text, { x: (W - font.widthOfTextAtSize(text, size)) / 2, y, size, font, color });
}

/** Letter-spaced text. PDF drawing has no tracking option, so glyphs are placed one by one. */
function spaced(page: PDFPage, text: string, y: number, size: number, font: PDFFont, color: RGB, tracking: number, x?: number) {
  const chars = [...text];
  const width = chars.reduce((sum, char) => sum + font.widthOfTextAtSize(char, size), 0) + tracking * (chars.length - 1);
  let cursor = x ?? (W - width) / 2;
  for (const char of chars) {
    page.drawText(char, { x: cursor, y, size, font, color });
    cursor += font.widthOfTextAtSize(char, size) + tracking;
  }
  return width;
}

/** Navy edge, a guilloche band of interlaced waves, and a double gold rule. */
function drawFrame(page: PDFPage) {
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: navy });
  page.drawRectangle({ x: 14, y: 14, width: W - 28, height: H - 28, color: paper, borderColor: gold, borderWidth: 1.2 });
  const band = 25, corner = 34;
  const sides: [number, number, number, boolean][] = [
    [corner, H - band, W - 2 * corner, true], [corner, band, W - 2 * corner, true],
    [band, corner, H - 2 * corner, false], [W - band, corner, H - 2 * corner, false],
  ];
  for (const [x0, y0, length, horizontal] of sides) {
    for (let wave = 0; wave < 3; wave++) {
      let d = '';
      for (let s = 0; s <= length; s += 1.5) {
        const offset = 5 * Math.sin((2 * Math.PI * s) / 16 + (wave * 2 * Math.PI) / 3);
        const x = horizontal ? x0 + s : x0 + offset, y = horizontal ? y0 + offset : y0 + s;
        d += `${d ? 'L' : 'M'}${x.toFixed(2)} ${(H - y).toFixed(2)}`;
      }
      // SVG paths are drawn from the top-left with y pointing down.
      page.drawSvgPath(d, { x: 0, y: H, borderColor: goldSoft, borderWidth: 0.4 });
    }
  }
  page.drawRectangle({ x: 36, y: 36, width: W - 72, height: H - 72, borderColor: gold, borderWidth: 0.9 });
  page.drawRectangle({ x: 40, y: 40, width: W - 80, height: H - 80, borderColor: goldSoft, borderWidth: 0.4 });
  for (const [x, y] of [[band, band], [W - band, band], [band, H - band], [W - band, H - band]]) {
    page.drawRectangle({ x: x - 9, y: y - 9, width: 18, height: 18, color: paper, borderColor: gold, borderWidth: 0.9 });
    page.drawSvgPath(`M${x} ${H - y - 6}L${x + 6} ${H - y}L${x} ${H - y + 6}L${x - 6} ${H - y}Z`, { x: 0, y: H, color: gold });
  }
}

/** Guilloche rosette that frames the journal seal. */
function drawRosette(page: PDFPage, cx: number, cy: number) {
  for (let ring = 0; ring < 3; ring++) {
    let d = '';
    for (let step = 0; step <= 720; step++) {
      const t = (step / 720) * 2 * Math.PI;
      const r = 46 + 2.5 * Math.sin(24 * t + (ring * 2 * Math.PI) / 3);
      d += `${step ? 'L' : 'M'}${(cx + r * Math.cos(t)).toFixed(2)} ${(H - cy - r * Math.sin(t)).toFixed(2)}`;
    }
    page.drawSvgPath(`${d}Z`, { x: 0, y: H, borderColor: goldSoft, borderWidth: 0.45 });
  }
  page.drawCircle({ x: cx, y: cy, size: 43, color: paper, borderColor: gold, borderWidth: 0.8 });
}

/** A centred group of lines; `before` is the space above it, rules have no lines. */
interface Block { lines: string[]; size: number; font?: PDFFont; color?: RGB; leading?: number; before: number }

const blockHeight = (block: Block) => block.before + (block.lines.length ? block.size * 0.74 + (block.lines.length - 1) * block.size * (block.leading || 1.2) : 0);

function drawBlocks(page: PDFPage, blocks: Block[], top: number) {
  let cursor = top;
  for (const block of blocks) {
    cursor -= block.before;
    if (!block.lines.length) {
      page.drawLine({ start: { x: W / 2 - 150, y: cursor }, end: { x: W / 2 + 150, y: cursor }, thickness: 0.7, color: gold });
      continue;
    }
    const leading = block.size * (block.leading || 1.2);
    const first = cursor - block.size * 0.74;
    block.lines.forEach((line, index) => centered(page, line, first - index * leading, block.size, block.font!, block.color!));
    cursor = first - (block.lines.length - 1) * leading;
  }
}

/** Largest name and title sizes whose text fits between the heading and the registry row. */
export function certificateBody(cert: Certificate, journal: string, fonts: Fonts): Block[] {
  const available = BODY_TOP - BODY_BOTTOM;
  const affiliation = cert.author_affiliation
    ? limit(wrap(cert.author_affiliation, fonts.sans, 9.5, BODY_WIDTH - 40), 2, fonts.sans, 9.5, BODY_WIDTH - 40) : [];
  const published = `published in ${clean(journal)}, Volume ${cert.issue_volume}, Issue ${cert.issue_number} (${cert.issue_year}), on ${certificateDate(cert.issue_date)}.`;
  // Four lines at the smallest size hold about 450 characters; measuring more is wasted work.
  const quoted = `“${clean(cert.article_title).slice(0, 600)}”`;
  const wrapped = new Map<string, string[]>();
  const measure = (kind: 'name' | 'title', size: number) => {
    const key = `${kind}:${size}`;
    if (!wrapped.has(key)) wrapped.set(key, wrap(kind === 'name' ? cert.author_name : quoted, fonts.serifBold, size, BODY_WIDTH));
    return wrapped.get(key)!;
  };
  const build = (nameSize: number, titleSize: number, titleLines: number): Block[] => {
    const name = limit(measure('name', nameSize), 2, fonts.serifBold, nameSize, BODY_WIDTH);
    const title = limit(measure('title', titleSize), titleLines, fonts.serifBold, titleSize, BODY_WIDTH, '”');
    return [
      { lines: ['This is to certify that'], size: 13, font: fonts.serifItalic, color: muted, before: 0 },
      { lines: name, size: nameSize, font: fonts.serifBold, color: navy, leading: 1.12, before: 14 },
      { lines: [], size: 0, before: nameSize * 0.42 + 6 },
      ...(affiliation.length ? [{ lines: affiliation, size: 9.5, font: fonts.sans, color: muted, leading: 1.4, before: 15 }] : []),
      { lines: ['is an author of the scientific article'], size: 12, font: fonts.serifItalic, color: muted, before: affiliation.length ? 18 : 20 },
      { lines: title, size: titleSize, font: fonts.serifBold, color: navy, leading: 1.3, before: 15 },
      { lines: limit(wrap(published, fonts.sans, 10.5, BODY_WIDTH), 2, fonts.sans, 10.5, BODY_WIDTH), size: 10.5, font: fonts.sans, color: teal, leading: 1.35, before: 17 },
    ];
  };
  const fits = (blocks: Block[]) => blocks.reduce((sum, block) => sum + blockHeight(block), 0) <= available;
  // The author's name is never shortened: use the largest size at which it fits on two lines.
  const nameSizes = [30, 28, 26, 24, 22, 20, 18, 16].filter(size => measure('name', size).length <= 2);
  for (const nameSize of nameSizes.length ? nameSizes : [16]) {
    for (let titleSize = 15; titleSize >= 10.5; titleSize -= 0.5) {
      const blocks = build(nameSize, titleSize, 4);
      const title = blocks[blocks.length - 2].lines;
      if (fits(blocks) && !title[title.length - 1].endsWith('…”')) return blocks;
    }
  }
  const smallest = nameSizes.at(-1) ?? 16;
  for (let lines = 4; lines >= 2; lines--) {
    const blocks = build(smallest, 10.5, lines);
    if (fits(blocks)) return blocks;
  }
  return build(smallest, 10.5, 2);
}

async function serviceMarks(doc: PDFDocument) {
  return Promise.all(certificateServices.map(async service => {
    const asset = service.name === 'Google Scholar' ? '/brands/google-scholar-mark.svg' : service.asset;
    const bytes = await readFile(path.join(process.cwd(), 'public', asset));
    return doc.embedPng(await sharp(bytes, { density: 192 }).resize({ width: 480, height: 128, fit: 'inside' }).png().toBuffer());
  }));
}

const hex = (value: string) => rgb(parseInt(value.slice(1, 3), 16) / 255, parseInt(value.slice(3, 5), 16) / 255, parseInt(value.slice(5, 7), 16) / 255);

// Each mark is drawn as on the website: same colours, one visual height, a
// common centre line, and equal gaps between marks rather than equal slots.
const ROW_Y = 60.5, MARK = 12, LABEL = 7.4, GAP = 15;
const scholarColours = ['#4285F4', '#EA4335', '#FBBC05', '#4285F4', '#34A853', '#EA4335'];

function drawServices(page: PDFPage, marks: PDFImage[], fonts: Fonts) {
  const baseline = ROW_Y - LABEL * 0.36;
  const label = (value: string, font: PDFFont) => font.widthOfTextAtSize(value, LABEL);
  const pieces = certificateServices.map((service, index) => {
    const mark = marks[index];
    const icon = (height: number) => mark.scaleToFit(height * 6, height);
    if (service.name === 'Google Scholar') {
      const size = icon(MARK), width = size.width + 3 + label('Google', fonts.sansBold) + label(' Scholar', fonts.sans);
      return { width, draw: (x: number) => {
        page.drawImage(mark, { x, y: ROW_Y - size.height / 2, ...size });
        let cursor = x + size.width + 3;
        [...'Google'].forEach((char, i) => {
          page.drawText(char, { x: cursor, y: baseline, size: LABEL, font: fonts.sansBold, color: hex(scholarColours[i]) });
          cursor += label(char, fonts.sansBold);
        });
        page.drawText(' Scholar', { x: cursor, y: baseline, size: LABEL, font: fonts.sans, color: hex('#5f6368') });
      } };
    }
    if (service.name === 'ORCID' || service.name === 'Open Access') {
      const text = service.name === 'ORCID' ? 'ORCID' : 'Open Access';
      const colour = service.name === 'ORCID' ? '#486923' : '#c25f00';
      const size = icon(MARK), width = size.width + 3 + label(text, fonts.sansBold);
      return { width, draw: (x: number) => {
        page.drawImage(mark, { x, y: ROW_Y - size.height / 2, ...size });
        page.drawText(text, { x: x + size.width + 3, y: baseline, size: LABEL, font: fonts.sansBold, color: hex(colour) });
      } };
    }
    // Crossref's wordmark sits low in its artwork, so it is drawn slightly taller.
    const size = icon(service.name === 'Crossref' ? 13 : 11);
    return { width: size.width, draw: (x: number) => page.drawImage(mark, { x, y: ROW_Y - size.height / 2, ...size }) };
  });
  const total = pieces.reduce((sum, piece) => sum + piece.width, 0) + GAP * (pieces.length - 1);
  let x = (W - total) / 2;
  for (const piece of pieces) { piece.draw(x); x += piece.width + GAP; }
  page.drawLine({ start: { x: (W - total) / 2 - 24, y: 72.5 }, end: { x: (W + total) / 2 + 24, y: 72.5 }, thickness: 0.4, color: goldSoft });
  centered(page, certificateServicesNote, 45, 5.6, fonts.sans, muted);
}

export async function generateCertificatePdf(cert: Certificate, verificationUrl: string, settings?: JournalSettings): Promise<Uint8Array> {
  if (cert.status !== 'valid') throw new Error('Certificate revoked');
  const doc = await PDFDocument.create();
  const fonts = await embedCertificateFonts(doc);
  const [seal, qr, marks] = await Promise.all([
    // 480 px is above 300 dpi at the printed seal size; the source file is 0.8 MB.
    sharp(path.join(process.cwd(), 'public/images/agm-journal-seal.png')).resize(480).png({ palette: true, compressionLevel: 9 }).toBuffer().then(bytes => doc.embedPng(bytes)),
    generateQrPngBuffer(verificationUrl).then(bytes => doc.embedPng(bytes)),
    serviceMarks(doc),
  ]);
  const page = doc.addPage([W, H]);
  const journal = clean(cert.journal_name || settings?.journal_name || 'AGM Journal');
  drawFrame(page);
  page.drawImage(seal, { x: W / 2 - 160, y: H / 2 - 175, width: 320, height: 320, opacity: 0.045 });

  // Heading
  spaced(page, journal.toUpperCase(), 512, 13, fonts.sansBold, navy, 3.2);
  spaced(page, englishTagline(settings?.tagline).toUpperCase(), 497, 6.8, fonts.sans, muted, 1.6);
  if (settings && isValidIssn(settings.issn_online)) spaced(page, `ISSN ${settings.issn_online} (ONLINE)`, 486, 6.4, fonts.sans, muted, 1.2);
  spaced(page, 'CERTIFICATE', 432, 44, fonts.serifBold, navy, 7);
  const subtitle = spaced(page, 'OF PUBLICATION', 410, 10, fonts.sansBold, gold, 5);
  for (const side of [-1, 1]) {
    const start = W / 2 + side * (subtitle / 2 + 14);
    page.drawLine({ start: { x: start, y: 413.5 }, end: { x: start + side * 90, y: 413.5 }, thickness: 0.8, color: gold });
  }

  // Body, centred vertically in its space
  const blocks = certificateBody(cert, journal, fonts);
  const height = blocks.reduce((sum, block) => sum + blockHeight(block), 0);
  drawBlocks(page, blocks, BODY_TOP - (BODY_TOP - BODY_BOTTOM - height) / 2);

  // Registry row: record details, the journal seal, QR verification
  const field = (label: string, value: string, y: number) => {
    spaced(page, label, y, 6.2, fonts.sansBold, gold, 1.4, 76);
    page.drawText(value, { x: 76, y: y - 13, size: 9.5, font: fonts.sansBold, color: navy });
  };
  field('CERTIFICATE NO.', clean(cert.certificate_number), 158);
  field('VERIFICATION CODE', clean(cert.verification_code), 127);
  field('DATE OF ISSUE', certificateDate(cert.created_at), 96);
  drawRosette(page, W / 2, 126);
  page.drawImage(seal, { x: W / 2 - 40, y: 86, width: 80, height: 80 });
  page.drawImage(qr, { x: W - 148, y: 86, width: 72, height: 72 });
  const right = W - 160;
  page.drawText('SCAN TO VERIFY', { x: right - fonts.sansBold.widthOfTextAtSize('SCAN TO VERIFY', 7), y: 146, size: 7, font: fonts.sansBold, color: gold });
  ['Authenticity and current status', 'are confirmed in the journal’s', 'online certificate registry.'].forEach((line, index) => {
    page.drawText(line, { x: right - fonts.sans.widthOfTextAtSize(line, 7.4), y: 131 - index * 11, size: 7.4, font: fonts.sans, color: muted });
  });
  drawServices(page, marks, fonts);

  doc.setTitle(`Certificate of Publication — ${clean(cert.author_name)}`);
  doc.setAuthor(journal);
  doc.setSubject(cert.certificate_number);
  doc.setKeywords([cert.certificate_number, cert.verification_code]);
  doc.setLanguage('en');
  return doc.save();
}
