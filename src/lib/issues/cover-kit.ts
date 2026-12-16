import type { JournalSettings, Language } from '@/types/journal';
import { siteBase } from '@/lib/site-url';
import { fitSize, text, wrap, type TextStyle } from './vector-text';

// Shared building blocks for issue and subject covers (1200 × 1697, A4 ratio).
// The family matches the certificate: deep ground, gold rules, guilloche line work.

export const W = 1200, H = 1697;
export const GOLD = '#c9a45c';
export const WHITE = '#ffffff';

export interface Palette { top: string; bottom: string; accent: string }

const r1 = (value: number) => Math.round(value * 10) / 10;
const polyline = (points: [number, number][]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${r1(x)} ${r1(y)}`).join('');

export function open(palette: Palette, title: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${title.replace(/[<>&"]/g, '')}">
<defs>
  <linearGradient id="ground" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="${palette.top}"/><stop offset="1" stop-color="${palette.bottom}"/></linearGradient>
  <radialGradient id="glow" cx="0.5" cy="0.6" r="0.55"><stop offset="0" stop-color="${palette.accent}" stop-opacity="0.16"/><stop offset="1" stop-color="${palette.accent}" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#ground)"/>
<rect width="${W}" height="${H}" fill="url(#glow)"/>`;
}

/** Double gold frame with diamond corner marks. */
export function frame() {
  const corners = [[56, 56], [W - 56, 56], [56, H - 56], [W - 56, H - 56]]
    .map(([x, y]) => `<path d="M${x} ${y - 9}L${x + 9} ${y}L${x} ${y + 9}L${x - 9} ${y}Z" fill="${GOLD}"/>`).join('');
  return `<rect x="44" y="44" width="${W - 88}" height="${H - 88}" fill="none" stroke="${GOLD}" stroke-width="2"/>
<rect x="56" y="56" width="${W - 112}" height="${H - 112}" fill="none" stroke="${GOLD}" stroke-opacity="0.45"/>${corners}`;
}

/** Horizontal guilloche field: sine lines whose amplitude swells towards the centre. */
export function waveField(top: number, bottom: number, color: string, seed: number, lines = 20, opacity = 0.22) {
  let d = '';
  for (let i = 0; i < lines; i++) {
    const base = top + ((bottom - top) * (i + 0.5)) / lines;
    const points: [number, number][] = [];
    for (let x = 64; x <= W - 64; x += 7) {
      const envelope = Math.exp(-(((x - W / 2) / 360) ** 2)) * Math.sin(Math.PI * (base - top) / (bottom - top));
      points.push([x, base + (6 + 22 * envelope) * Math.sin(x / (22 + (seed % 5) * 2) + i * 0.55 + seed)]);
    }
    d += polyline(points);
  }
  return `<path d="${d}" fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="1.2"/>`;
}

/** Spirograph-style rosette; `seed` varies petal counts so each issue differs. */
export function rosette(cx: number, cy: number, radius: number, color: string, seed: number) {
  const rings = [
    { r: radius, a: radius * 0.07, k: 24 + (seed % 3) * 4, o: 0.75 },
    { r: radius * 0.86, a: radius * 0.09, k: 18 + (seed % 4) * 2, o: 0.6 },
    { r: radius * 0.71, a: radius * 0.06, k: 30 + (seed % 2) * 6, o: 0.55 },
    { r: radius * 0.56, a: radius * 0.1, k: 12 + (seed % 3) * 2, o: 0.5 },
  ];
  let out = '';
  rings.forEach((ring, index) => {
    for (const phase of [0, Math.PI / ring.k]) {
      const points: [number, number][] = [];
      for (let step = 0; step <= 540; step++) {
        const t = (step / 540) * Math.PI * 2;
        const r = ring.r + ring.a * Math.sin(ring.k * t + phase + index);
        points.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
      }
      out += `<path d="${polyline(points)}Z" fill="none" stroke="${color}" stroke-opacity="${ring.o}" stroke-width="1.3"/>`;
    }
  });
  return out + `<circle cx="${cx}" cy="${cy}" r="${r1(radius * 1.1)}" fill="none" stroke="${color}" stroke-opacity="0.35"/>`;
}

const mastheadCopy: Record<Language, { eyebrow: string; subtitle: string }> = {
  uz: { eyebrow: 'XALQARO KO‘P TARMOQLI ILMIY JURNAL', subtitle: 'Ilmiy tadqiqotlar · Tahlil · Kashfiyotlar' },
  en: { eyebrow: 'INTERNATIONAL MULTIDISCIPLINARY SCIENTIFIC JOURNAL', subtitle: 'Research · Analysis · Discovery' },
  ru: { eyebrow: 'МЕЖДУНАРОДНЫЙ МЕЖДИСЦИПЛИНАРНЫЙ НАУЧНЫЙ ЖУРНАЛ', subtitle: 'Исследования · Анализ · Открытия' },
};

/** Journal name as a masthead: a short first word becomes the monogram, as in the site logo. */
export function masthead(settings: Pick<JournalSettings, 'journal_name'>, lang: Language, accent: string, scale = 1) {
  const copy = mastheadCopy[lang] || mastheadCopy.uz;
  const words = settings.journal_name.trim().split(/\s+/);
  const monogram = words.length > 1 && words[0].length <= 5;
  const y = (value: number) => 70 + (value - 70) * scale;
  let out = '';
  const eyebrow: TextStyle = { font: 'sansBold', size: 19, tracking: 7 };
  out += text(copy.eyebrow, W / 2, y(150), { ...eyebrow, size: fitSize(copy.eyebrow, eyebrow, 960) }, GOLD, 'middle');
  if (monogram) {
    const mark: TextStyle = { font: 'serifBold', size: 225 * scale, tracking: 4 };
    out += text(words[0].toUpperCase(), W / 2, y(338), { ...mark, size: fitSize(words[0].toUpperCase(), mark, 900) }, WHITE, 'middle');
    const rest = words.slice(1).join(' ').toUpperCase();
    const restStyle: TextStyle = { font: 'sans', size: 48 * scale, tracking: 26 * scale };
    out += text(rest, W / 2, y(412), { ...restStyle, size: fitSize(rest, restStyle, 900) }, WHITE, 'middle');
  } else {
    const name = settings.journal_name.toUpperCase();
    const style: TextStyle = { font: 'serifBold', size: 120 * scale, tracking: 3 };
    out += text(name, W / 2, y(360), { ...style, size: fitSize(name, style, 960) }, WHITE, 'middle');
  }
  const ruleY = y(458);
  out += `<path d="M300 ${ruleY}H574M626 ${ruleY}H900" stroke="${GOLD}" stroke-width="1.6"/><path d="M600 ${ruleY - 9}L609 ${ruleY}L600 ${ruleY + 9}L591 ${ruleY}Z" fill="${GOLD}"/>`;
  out += text(copy.subtitle, W / 2, y(512), { font: 'serifItalic', size: 31 * scale }, accent, 'middle');
  return out;
}

/** Three labelled cells (e.g. volume, issue, year) between gold hairlines. */
export function infoBand(cells: [string, string][], top: number, accent: string) {
  const width = 960, left = (W - width) / 2, cell = width / cells.length;
  let out = `<path d="M${left} ${top}H${left + width}M${left} ${top + 108}H${left + width}" stroke="${GOLD}" stroke-opacity="0.8"/>`;
  cells.forEach(([label, value], index) => {
    const cx = left + cell * index + cell / 2;
    if (index) out += `<path d="M${left + cell * index} ${top + 22}V${top + 86}" stroke="${GOLD}" stroke-opacity="0.45"/>`;
    out += text(label, cx, top + 40, { font: 'sansBold', size: 16, tracking: 5 }, accent, 'middle');
    out += text(value, cx, top + 88, { font: 'serifBold', size: fitSize(value, { font: 'serifBold', size: 42 }, cell - 30) }, WHITE, 'middle');
  });
  return out;
}

/** Centred lines of small text, wrapped to the cover's measure. */
export function paragraph(value: string, top: number, style: TextStyle, fill: string, maxLines = 3, width = 960, leading = 1.55) {
  return wrap(value, style, width).slice(0, maxLines)
    .map((line, index) => text(line, W / 2, top + index * style.size * leading, style, fill, 'middle')).join('');
}

const footerCopy: Record<Language, string> = {
  uz: 'OCHIQ KIRISH · CC BY 4.0',
  en: 'OPEN ACCESS · CC BY 4.0',
  ru: 'ОТКРЫТЫЙ ДОСТУП · CC BY 4.0',
};

/** Publisher, access licence, address and ISSN. */
export function footer(settings: Pick<JournalSettings, 'journal_name' | 'publisher' | 'issn_online' | 'issn_print'>, lang: Language, accent: string) {
  const publisher = (settings.publisher || settings.journal_name).slice(0, 90);
  let host = '';
  try { host = new URL(siteBase()).host; } catch { host = ''; }
  const issn = settings.issn_online ? `ISSN ${settings.issn_online} (ONLINE)` : settings.issn_print ? `ISSN ${settings.issn_print}` : '';
  let out = `<path d="M120 1532H1080" stroke="${GOLD}" stroke-opacity="0.8"/>`;
  out += text(publisher, 120, 1584, { font: 'sansBold', size: fitSize(publisher, { font: 'sansBold', size: 23 }, 560) }, WHITE);
  out += text(footerCopy[lang] || footerCopy.uz, 1080, 1584, { font: 'sansBold', size: 16, tracking: 4 }, GOLD, 'end');
  if (host) out += text(host, 120, 1622, { font: 'sans', size: 17, tracking: 3 }, accent);
  if (issn) out += text(issn, 1080, 1622, { font: 'sans', size: 16, tracking: 3 }, accent, 'end');
  return out;
}
