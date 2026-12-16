import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { JournalSettings, Language } from '@/types/journal';
import { siteBase } from '@/lib/site-url';
import { fitSize, measure, text, wrap, type TextStyle } from './vector-text';

// Classic academic cover (1200 × 1697, A4 ratio): cream paper, a deep masthead
// band, a generative artwork panel, the articles of the issue, and the journal
// seal. All text is vector outlines (vector-text.ts), so a server without fonts
// renders it unchanged.

export const W = 1200, H = 1697;
export const GOLD = '#c9a45c';
const PAPER = '#f7f3ea', INK = '#14263a', SEPIA = '#6a5a3a', LABEL = '#8a6a2c', RULE = '#d8cdb6';

export interface CoverArticle { title: string; authors: string[] }
export interface CoverTheme { band: string }

const copy: Record<Language, {
  eyebrow: string; tagline: string; edition: (volume: number, issue: number) => string;
  inIssue: string; inCollection: string; collection: string; more: (count: number) => string;
  fields: string; scope: string; open: string; access: string; photo: string;
}> = {
  uz: {
    eyebrow: 'XALQARO KO‘P TARMOQLI ILMIY JURNAL', tagline: 'Ilmiy tadqiqotlar · Tahlil · Kashfiyotlar',
    edition: (v, n) => `JILD ${v} · SON ${n}`, inIssue: 'USHBU SONDA', inCollection: 'USHBU TO‘PLAMDA', collection: 'MAVZULI TO‘PLAM',
    more: count => `va yana ${count} ta maqola`, fields: 'FAN YO‘NALISHLARI', scope: 'YO‘NALISH DOIRASI', open: 'Maqolalar qabul qilinmoqda', access: 'OCHIQ KIRISH · CC BY 4.0', photo: 'Surat',
  },
  en: {
    eyebrow: 'INTERNATIONAL MULTIDISCIPLINARY SCIENTIFIC JOURNAL', tagline: 'Research · Analysis · Discovery',
    edition: (v, n) => `VOLUME ${v} · ISSUE ${n}`, inIssue: 'IN THIS ISSUE', inCollection: 'IN THIS COLLECTION', collection: 'SUBJECT COLLECTION',
    more: count => `and ${count} more article${count === 1 ? '' : 's'}`, fields: 'RESEARCH FIELDS', scope: 'SCOPE', open: 'Submissions are open', access: 'OPEN ACCESS · CC BY 4.0', photo: 'Image',
  },
  ru: {
    eyebrow: 'МЕЖДУНАРОДНЫЙ МЕЖДИСЦИПЛИНАРНЫЙ НАУЧНЫЙ ЖУРНАЛ', tagline: 'Исследования · Анализ · Открытия',
    edition: (v, n) => `ТОМ ${v} · ВЫПУСК ${n}`, inIssue: 'В ЭТОМ ВЫПУСКЕ', inCollection: 'В ЭТОЙ КОЛЛЕКЦИИ', collection: 'ТЕМАТИЧЕСКАЯ КОЛЛЕКЦИЯ',
    more: count => `и ещё статей: ${count}`, fields: 'НАУЧНЫЕ НАПРАВЛЕНИЯ', scope: 'ТЕМАТИКА', open: 'Приём статей открыт', access: 'ОТКРЫТЫЙ ДОСТУП · CC BY 4.0', photo: 'Фото',
  },
};
export const coverCopy = (lang: Language) => copy[lang] || copy.uz;

/**
 * Public-domain cover photographs in public/images/covers (sources, authors and
 * licences in credits.json). Each name maps to the short credit printed under it.
 */
const photoCredits: Record<string, string> = {
  issue: 'NASA',
  'natural-sciences': 'NASA, ESA, Hubble Heritage Team',
  'engineering-technology': 'U.S. Department of Energy',
  'medicine-life-sciences': 'National Institutes of Health',
  'economics-business': 'Carol M. Highsmith, Library of Congress',
  'social-sciences': 'Carol M. Highsmith, Library of Congress',
  'education-humanities': 'Carol M. Highsmith, Library of Congress',
  multidisciplinary: 'NASA Goddard Space Flight Center',
};
export const coverPhotos = Object.keys(photoCredits);

const photoData = new Map<string, string>();
function photoUri(name: string) {
  let uri = photoData.get(name);
  if (!uri) {
    uri = `data:image/jpeg;base64,${readFileSync(path.join(process.cwd(), 'public/images/covers', `${name}.jpg`)).toString('base64')}`;
    photoData.set(name, uri);
  }
  return uri;
}

export function paper(title: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${title.replace(/[<>&"]/g, '')}"><rect width="${W}" height="${H}" fill="${PAPER}"/>`;
}

/** Deep masthead band: journal name as in the site logo, edition and year on the right. */
export function masthead(settings: Pick<JournalSettings, 'journal_name'>, lang: Language, band: string, edition: string, year: string) {
  const t = coverCopy(lang);
  let out = `<rect width="${W}" height="350" fill="${band}"/><rect y="350" width="${W}" height="6" fill="${GOLD}"/>`;
  const eyebrow: TextStyle = { font: 'sansBold', size: 19, tracking: 6 };
  out += text(t.eyebrow, 90, 110, { ...eyebrow, size: fitSize(t.eyebrow, eyebrow, 1020) }, GOLD);
  const words = settings.journal_name.trim().split(/\s+/);
  if (words.length > 1 && words[0].length <= 5) {
    const mark: TextStyle = { font: 'serifBold', size: 170, tracking: 2 };
    const first = words[0].toUpperCase(), rest = words.slice(1).join(' ').toUpperCase();
    out += text(first, 84, 262, mark, '#ffffff');
    const restX = 92 + measure(first, mark) + 10;
    out += text(rest, restX, 262, { font: 'sans', size: fitSize(rest, { font: 'sans', size: 44, tracking: 16 }, 770 - restX), tracking: 16 }, '#ffffff');
  } else {
    const name = settings.journal_name.toUpperCase();
    out += text(name, 88, 250, { font: 'serifBold', size: fitSize(name, { font: 'serifBold', size: 110 }, 660) }, '#ffffff');
  }
  out += text(t.tagline, 92, 312, { font: 'serifItalic', size: 26 }, '#d6d0c2', undefined, 0.85);
  out += text(edition, 1110, 228, { font: 'sansBold', size: fitSize(edition, { font: 'sansBold', size: 22, tracking: 4 }, 330), tracking: 4 }, '#ffffff', 'end');
  out += text(year, 1110, 290, { font: 'serifBold', size: 56 }, GOLD, 'end');
  return out;
}

/** Where the artwork ends: lower when there are no articles to list beneath it. */
export const artBottom = (hasArticles: boolean) => (hasArticles ? 1050 : 1250);

/** The photograph panel with its credit; an optional caption strip names a subject collection. */
export function artPanel(theme: CoverTheme, photo: string, lang: Language, caption?: { label: string; title: string }, bottom = 1050) {
  const height = bottom - 410;
  const name = photoCredits[photo] ? photo : 'issue';
  let out = `<rect x="90" y="410" width="1020" height="${height}" fill="${theme.band}"/>`;
  out += `<clipPath id="photo"><rect x="90" y="410" width="1020" height="${height}"/></clipPath>`;
  out += `<image href="${photoUri(name)}" x="90" y="410" width="1020" height="${height}" preserveAspectRatio="xMidYMid slice" clip-path="url(#photo)"/>`;
  out += text(`${coverCopy(lang).photo}: ${photoCredits[name]}`, 1110, bottom + 26, { font: 'sans', size: 15 }, SEPIA, 'end');
  if (caption) {
    out += `<rect x="90" y="${bottom - 125}" width="1020" height="125" fill="${theme.band}" fill-opacity="0.86"/>`;
    out += text(caption.label, 122, bottom - 80, { font: 'sansBold', size: 17, tracking: 6 }, GOLD);
    const style: TextStyle = { font: 'serifBold', size: fitSize(caption.title, { font: 'serifBold', size: 52 }, 956) };
    out += text(caption.title, 120, bottom - 22, style, '#ffffff');
  }
  return out;
}

const siteHost = () => { try { return new URL(siteBase()).host; } catch { return ''; } };

/** Author names typed in lower case are shown with capitals; others as entered. */
function displayName(name: string) {
  const value = name.replace(/\s+/g, ' ').trim();
  return value === value.toLowerCase() ? value.replace(/(^|[\s-])(\p{L})/gu, (_m, gap: string, letter: string) => gap + letter.toUpperCase()) : value;
}

/** "In this issue": as many articles as fit, then a count of the rest. */
export function articleList(label: string, articles: CoverArticle[], lang: Language, fallback: { label: string; body: string }) {
  const t = coverCopy(lang);
  if (!articles.length) {
    // Below the taller artwork: the scope, then a call for papers with the submission address.
    const top = artBottom(false) + 68;
    let out = text(fallback.label, 90, top, { font: 'sansBold', size: 17, tracking: 6 }, LABEL);
    const body: TextStyle = { font: 'serif', size: 28 };
    const lines = wrap(fallback.body, body, 1020).slice(0, 3);
    lines.forEach((line, i) => { out += text(line, 90, top + 48 + i * 40, body, INK); });
    const box = top + 48 + (lines.length - 1) * 40 + 24;
    if (box + 64 <= 1536) {
      out += `<rect x="90" y="${box}" width="1020" height="64" fill="none" stroke="${GOLD}" stroke-width="1.6"/>`;
      out += text(t.open, 116, box + 41, { font: 'sansBold', size: 21 }, INK);
      const host = siteHost();
      if (host) out += text(`${host}/${lang}/submit`, 1084, box + 41, { font: 'sans', size: 19, tracking: 1 }, SEPIA, 'end');
    }
    return out;
  }
  let out = text(label, 90, 1118, { font: 'sansBold', size: 17, tracking: 6 }, LABEL);
  const titleStyle: TextStyle = { font: 'serifBold', size: 25 };
  let y = 1163, shown = 0;
  for (const article of articles) {
    const lines = wrap(article.title.replace(/\s+/g, ' ').trim(), titleStyle, 1020);
    const kept = lines.length > 2 ? [...lines.slice(0, 1), `${lines[1].replace(/[\s,.;:–—-]+$/, '')}…`] : lines;
    const needed = kept.length * 33 + 54;
    if (y + needed > 1520 && shown) break;
    kept.forEach((line, i) => { out += text(line, 90, y + i * 33, titleStyle, INK); });
    y += kept.length * 33;
    const authors = article.authors.map(displayName).join(', ');
    out += text(authors, 90, y + 4, { font: 'sans', size: fitSize(authors, { font: 'sans', size: 20 }, 1020, 14) }, SEPIA);
    y += 54;
    out += `<path d="M90 ${y - 20}H1110" stroke="${RULE}"/>`;
    shown++;
  }
  if (shown < articles.length) out += text(t.more(articles.length - shown), 90, Math.min(y + 8, 1528), { font: 'serifItalic', size: 21 }, SEPIA);
  return out;
}

/** Publisher and address on the left; access licence and a real ISSN on the right. */
export function footer(settings: Pick<JournalSettings, 'journal_name' | 'publisher' | 'issn_online' | 'issn_print'>, lang: Language, band: string) {
  const publisher = (settings.publisher || settings.journal_name).slice(0, 90);
  const host = siteHost();
  const issn = settings.issn_online ? `ISSN ${settings.issn_online} (Online)` : settings.issn_print ? `ISSN ${settings.issn_print}` : '';
  let out = `<path d="M90 1546H1110" stroke="${band}" stroke-width="2"/>`;
  out += text(publisher, 90, 1600, { font: 'sansBold', size: fitSize(publisher, { font: 'sansBold', size: 24 }, 660) }, INK);
  if (host) out += text(host, 90, 1636, { font: 'sans', size: 20, tracking: 2 }, SEPIA);
  out += text(coverCopy(lang).access, 1110, 1600, { font: 'sansBold', size: 17, tracking: 4 }, LABEL, 'end');
  if (issn) out += text(issn, 1110, 1636, { font: 'sans', size: 18 }, SEPIA, 'end');
  return out;
}
