import type { Issue, JournalSettings, Language } from '@/types/journal';
import { findSubject } from '@/lib/subjects';
import { GOLD, W, WHITE, footer, frame, infoBand, masthead, open, paragraph, rosette, waveField, type Palette } from './cover-kit';
import { fitSize, text, wrap, type TextStyle } from './vector-text';

const palettes: Record<string, Palette> = {
  'natural-sciences': { top: '#11464a', bottom: '#082426', accent: '#86d4c2' },
  'engineering-technology': { top: '#163059', bottom: '#0a1631', accent: '#94bde6' },
  'medicine-life-sciences': { top: '#1d5141', bottom: '#0c271f', accent: '#ace0a8' },
  'economics-business': { top: '#5a2234', bottom: '#2a0f19', accent: '#ecb699' },
  'social-sciences': { top: '#2f3a78', bottom: '#151a3f', accent: '#b6c0f4' },
  'education-humanities': { top: '#6b4f17', bottom: '#33250a', accent: '#efd492' },
  multidisciplinary: { top: '#143450', bottom: '#0a1b2b', accent: '#9cc9bf' },
};

const copyByLang: Record<Language, { label: string; volume: string; issue: string; year: string; fallback: string; defaultTitle: string }> = {
  uz: { label: 'MAVZULI TO‘PLAM', volume: 'JILD', issue: 'SON', year: 'YIL', fallback: 'Ochiq kirishdagi ilmiy maqolalar to‘plami', defaultTitle: 'Ko‘p tarmoqli tadqiqotlar' },
  en: { label: 'SUBJECT COLLECTION', volume: 'VOLUME', issue: 'ISSUE', year: 'YEAR', fallback: 'An open-access collection of research articles', defaultTitle: 'Multidisciplinary research' },
  ru: { label: 'ТЕМАТИЧЕСКАЯ КОЛЛЕКЦИЯ', volume: 'ТОМ', issue: 'ВЫПУСК', year: 'ГОД', fallback: 'Коллекция научных статей в открытом доступе', defaultTitle: 'Междисциплинарные исследования' },
};

const r1 = (value: number) => Math.round(value * 10) / 10;
const line = (color: string, width = 2.2, opacity = 0.85) => `fill="none" stroke="${color}" stroke-width="${width}" stroke-opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round"`;

/** Line illustrations centred on (cx, cy), about 560 px wide. */
function motif(subjectId: string, cx: number, cy: number, accent: string, ground: string) {
  if (subjectId === 'natural-sciences') {
    const orbits = [0, 60, 120].map(angle => `<ellipse cx="${cx}" cy="${cy}" rx="265" ry="92" transform="rotate(${angle} ${cx} ${cy})" ${line(accent)}/>`).join('');
    const electrons = [[0, 0.3], [60, 2.2], [120, 4.1]].map(([angle, t]) => {
      const a = (angle * Math.PI) / 180, x = 265 * Math.cos(t), y = 92 * Math.sin(t);
      return `<circle cx="${r1(cx + x * Math.cos(a) - y * Math.sin(a))}" cy="${r1(cy + x * Math.sin(a) + y * Math.cos(a))}" r="11" fill="${GOLD}"/>`;
    }).join('');
    return `${[60, 110, 160].map(r => `<circle cx="${cx}" cy="${cy}" r="${r}" ${line(accent, 1, 0.25)}/>`).join('')}${orbits}${electrons}<circle cx="${cx}" cy="${cy}" r="30" fill="${accent}"/><circle cx="${cx}" cy="${cy}" r="44" ${line(GOLD, 2, 0.9)}/>`;
  }
  if (subjectId === 'engineering-technology') {
    let grid = '';
    for (let x = cx - 280; x <= cx + 280; x += 40) grid += `M${x} ${cy - 250}V${cy + 250}`;
    for (let y = cy - 240; y <= cy + 240; y += 40) grid += `M${cx - 290} ${y}H${cx + 290}`;
    const teeth = 16, outer = 205, inner = 172, points: string[] = [];
    for (let i = 0; i < teeth * 4; i++) {
      const angle = (i / (teeth * 4)) * Math.PI * 2, r = i % 4 < 2 ? outer : inner;
      points.push(`${r1(cx + r * Math.cos(angle))} ${r1(cy + r * Math.sin(angle))}`);
    }
    const signal = Array.from({ length: 121 }, (_, i) => { const x = cx - 300 + i * 5; return `${i ? 'L' : 'M'}${x} ${r1(cy + 60 * Math.sin(i / 7) * Math.exp(-(((i - 60) / 45) ** 2)))}`; }).join('');
    return `<path d="${grid}" ${line(accent, 1, 0.22)}/><path d="M${points.join('L')}Z" ${line(accent, 2.4)}/><circle cx="${cx}" cy="${cy}" r="120" ${line(accent, 1.6, 0.6)}/><circle cx="${cx}" cy="${cy}" r="58" ${line(GOLD, 2.6, 0.95)}/><path d="${signal}" ${line(GOLD, 2.6, 0.95)}/>`;
  }
  if (subjectId === 'medicine-life-sciences') {
    let strands = '', rungs = '';
    for (const phase of [0, Math.PI]) {
      strands += `<path d="${Array.from({ length: 141 }, (_, i) => { const x = cx - 300 + i * (600 / 140); return `${i ? 'L' : 'M'}${r1(x)} ${r1(cy + 110 * Math.sin((x - cx) / 62 + phase))}`; }).join('')}" ${line(phase ? GOLD : accent, 3.2, 0.95)}/>`;
    }
    for (let x = cx - 290; x <= cx + 290; x += 22) {
      const y = 110 * Math.sin((x - cx) / 62);
      rungs += `M${x} ${r1(cy + y)}V${r1(cy - y)}`;
    }
    return `<circle cx="${cx}" cy="${cy}" r="240" ${line(accent, 1, 0.22)}/><circle cx="${cx}" cy="${cy}" r="180" ${line(accent, 1, 0.16)}/><path d="${rungs}" ${line(accent, 1.6, 0.5)}/>${strands}`;
  }
  if (subjectId === 'economics-business') {
    const base = cy + 200, bars = [90, 140, 120, 200, 250, 230, 320];
    const barPaths = bars.map((h, i) => { const x = cx - 270 + i * 82; return `<rect x="${x}" y="${base - h}" width="46" height="${h}" fill="${accent}" fill-opacity="${0.12 + i * 0.05}" stroke="${accent}" stroke-opacity="0.8" stroke-width="1.6"/>`; }).join('');
    const trend = bars.map((h, i) => [cx - 247 + i * 82, base - h - 50] as const);
    const trendPath = trend.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
    const axis = `M${cx - 300} ${base}H${cx + 300}M${cx - 300} ${base}V${cy - 230}`;
    const ticks = [0, 1, 2, 3, 4].map(i => `M${cx - 300} ${base - i * 90}H${cx + 300}`).join('');
    return `<path d="${ticks}" ${line(accent, 1, 0.18)}/><path d="${axis}" ${line(accent, 1.8, 0.7)}/>${barPaths}<path d="${trendPath}" ${line(GOLD, 3.2, 0.95)}/>${trend.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="${ground}" stroke="${GOLD}" stroke-width="3"/>`).join('')}`;
  }
  if (subjectId === 'social-sciences') {
    const nodes: [number, number, number][] = [[cx, cy, 30]];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 - Math.PI / 2; nodes.push([cx + 150 * Math.cos(a), cy + 150 * Math.sin(a), 18]); }
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; nodes.push([cx + 265 * Math.cos(a), cy + 245 * Math.sin(a), 12]); }
    let edges = '';
    for (let i = 1; i <= 6; i++) edges += `M${r1(nodes[0][0])} ${r1(nodes[0][1])}L${r1(nodes[i][0])} ${r1(nodes[i][1])}M${r1(nodes[i][0])} ${r1(nodes[i][1])}L${r1(nodes[(i % 6) + 1][0])} ${r1(nodes[(i % 6) + 1][1])}`;
    for (let i = 7; i < nodes.length; i++) {
      const near = 1 + Math.round(((i - 7) / 9) * 6) % 6;
      edges += `M${r1(nodes[i][0])} ${r1(nodes[i][1])}L${r1(nodes[near][0])} ${r1(nodes[near][1])}M${r1(nodes[i][0])} ${r1(nodes[i][1])}L${r1(nodes[i + 1 < nodes.length ? i + 1 : 7][0])} ${r1(nodes[i + 1 < nodes.length ? i + 1 : 7][1])}`;
    }
    return `<path d="${edges}" ${line(accent, 1.8, 0.7)}/>${nodes.map(([x, y, r], i) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r}" fill="${i ? ground : accent}" stroke="${i && i <= 6 ? GOLD : accent}" stroke-width="3"/>`).join('')}`;
  }
  if (subjectId === 'education-humanities') {
    const spine = cy + 150;
    const rays = Array.from({ length: 13 }, (_, i) => { const a = Math.PI + (i / 12) * Math.PI; return `M${r1(cx + 70 * Math.cos(a))} ${r1(cy - 40 + 70 * Math.sin(a))}L${r1(cx + 260 * Math.cos(a))} ${r1(cy - 40 + 260 * Math.sin(a))}`; }).join('');
    const page = (side: number) => `M${cx} ${spine}Q${cx + side * 140} ${spine - 70} ${cx + side * 290} ${spine - 20}V${spine + 120}Q${cx + side * 140} ${spine + 70} ${cx} ${spine + 140}Z`;
    let pageLines = '';
    for (let i = 0; i < 5; i++) for (const side of [-1, 1]) pageLines += `M${cx + side * 40} ${spine + 4 + i * 24}Q${cx + side * 140} ${spine - 46 + i * 24} ${cx + side * 250} ${spine + i * 24}`;
    return `<path d="${rays}" ${line(GOLD, 2, 0.75)}/><circle cx="${cx}" cy="${cy - 40}" r="56" ${line(GOLD, 2.6, 0.95)}/><path d="${page(-1)}${page(1)}" fill="${ground}" fill-opacity="0.6" ${line(accent, 2.6).replace('fill="none" ', '')}/><path d="${pageLines}" ${line(accent, 1.4, 0.6)}/>`;
  }
  return rosette(cx, cy, 240, GOLD, 5);
}

/**
 * Subject-collection cover: masthead, the subject title, a line illustration for
 * the field, the issue band and the publisher. Text is vector outlines.
 */
export function subjectCoverSvg(
  subjectId: string,
  issue: Issue | undefined,
  settings: Pick<JournalSettings, 'journal_name' | 'publisher' | 'issn_online' | 'issn_print'>,
  lang: Language = 'uz'
): string {
  const subject = findSubject(subjectId);
  const palette = palettes[subjectId] || palettes.multidisciplinary;
  const t = copyByLang[lang] || copyByLang.uz;
  const title = subject?.labels[lang] || subject?.labels.uz || t.defaultTitle;

  // Largest title size that fits on at most two lines.
  let style: TextStyle = { font: 'serifBold', size: 96 };
  let lines = wrap(title, style, 980);
  // A short title reads better on one line, even slightly smaller.
  const single = fitSize(title, style, 980);
  if (lines.length > 1 && single >= 82) { style = { ...style, size: single }; lines = [title]; }
  while ((lines.length > 2 || lines.some(item => fitSize(item, style, 980) < style.size)) && style.size > 58) {
    style = { ...style, size: style.size - 4 };
    lines = wrap(title, style, 980);
  }
  // Cap height is ~0.72 em: keep 34 px under the label, and centre a single line in the two-line box.
  const titleTop = 556 + 34 + style.size * 0.72 + (lines.length > 1 ? 0 : style.size * 0.57);
  const titleSvg = lines.slice(0, 2).map((item, i) => text(item, W / 2, titleTop + i * style.size * 1.14, style, WHITE, 'middle')).join('');

  const band = issue
    ? infoBand([[t.volume, String(issue.volume)], [t.issue, String(issue.issue_number)], [t.year, String(issue.year)]], 1380, palette.accent)
    : `<path d="M120 1388H1080M120 1488H1080" stroke="${GOLD}" stroke-opacity="0.8"/>${paragraph(t.fallback, 1450, { font: 'serifItalic', size: 30 }, palette.accent, 1)}`;

  return `${open(palette, `${settings.journal_name} — ${title}`)}
${frame()}
${masthead(settings, lang, palette.accent, 0.82)}
${text(t.label, W / 2, 556, { font: 'sansBold', size: 19, tracking: 8 }, GOLD, 'middle')}
${titleSvg}
${waveField(820, 1340, palette.accent, subjectId.length, 16, 0.16)}
${motif(subjectId, W / 2, 1078, palette.accent, palette.bottom)}
${band}
${footer(settings, lang, palette.accent)}
</svg>`;
}
