import type { Issue, JournalSettings, Language } from '@/types/journal';
import { subjectCollections, subjectLabel } from '@/lib/subjects';
import { GOLD, H, W, WHITE, footer, frame, infoBand, masthead, open, paragraph, rosette, waveField, type Palette } from './cover-kit';
import { text } from './vector-text';

const palette: Palette = { top: '#143450', bottom: '#0a1b2b', accent: '#9cc9bf' };

const copyByLang: Record<Language, { volume: string; issue: string; year: string; medallion: string; fields: string }> = {
  uz: { volume: 'JILD', issue: 'SON', year: 'YIL', medallion: 'SON', fields: 'FAN YO‘NALISHLARI' },
  en: { volume: 'VOLUME', issue: 'ISSUE', year: 'YEAR', medallion: 'ISSUE', fields: 'RESEARCH FIELDS' },
  ru: { volume: 'ТОМ', issue: 'ВЫПУСК', year: 'ГОД', medallion: 'ВЫПУСК', fields: 'НАУЧНЫЕ НАПРАВЛЕНИЯ' },
};

/**
 * Issue cover: masthead, volume/issue/year band, a guilloche rosette carrying
 * the issue number (its pattern varies by issue), the research fields and the
 * publisher. All text is vector outlines; see vector-text.ts.
 */
export function issueCoverSvg(
  issue: Pick<Issue, 'volume' | 'issue_number' | 'year'>,
  settings: Pick<JournalSettings, 'journal_name' | 'publisher' | 'issn_online' | 'issn_print'>,
  lang: Language = 'uz'
) {
  const t = copyByLang[lang] || copyByLang.uz;
  const seed = issue.volume * 7 + issue.issue_number * 3 + issue.year;
  const cx = W / 2, cy = 1005;
  const fields = subjectCollections.map(subject => subjectLabel(subject.id, lang)).join('  ·  ');
  return `${open(palette, `${settings.journal_name} — ${issue.year}, ${issue.volume}/${issue.issue_number}`)}
${frame()}
${masthead(settings, lang, palette.accent)}
${infoBand([[t.volume, String(issue.volume)], [t.issue, String(issue.issue_number)], [t.year, String(issue.year)]], 560, palette.accent)}
${waveField(705, 1305, palette.accent, seed)}
${rosette(cx, cy, 262, GOLD, seed)}
<circle cx="${cx}" cy="${cy}" r="112" fill="${palette.bottom}" stroke="${GOLD}" stroke-width="2.5"/>
<circle cx="${cx}" cy="${cy}" r="100" fill="none" stroke="${GOLD}" stroke-opacity="0.5"/>
${text(t.medallion, cx, cy - 34, { font: 'sansBold', size: 17, tracking: 6 }, GOLD, 'middle')}
${text(String(issue.issue_number).padStart(2, '0'), cx, cy + 52, { font: 'serifBold', size: 92 }, WHITE, 'middle')}
${text(t.fields, W / 2, 1378, { font: 'sansBold', size: 16, tracking: 6 }, GOLD, 'middle')}
${paragraph(fields, 1424, { font: 'sans', size: 22 }, palette.accent, 3, 940, 1.6)}
${footer(settings, lang, palette.accent)}
</svg>`;
}

export { H as COVER_HEIGHT, W as COVER_WIDTH };
