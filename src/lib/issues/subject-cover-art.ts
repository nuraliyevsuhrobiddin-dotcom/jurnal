import type { Issue, JournalSettings, Language } from '@/types/journal';
import { findSubject, subjectScope } from '@/lib/subjects';
import { articleList, artBottom, artPanel, coverCopy, coverPhotos, footer, masthead, paper, type CoverArticle, type CoverTheme } from './cover-kit';

// Each field has its own band colour; its photograph shares the subject's id.
const themes: Record<string, CoverTheme> = {
  'natural-sciences': { band: '#0f3b3e' },
  'engineering-technology': { band: '#132a4d' },
  'medicine-life-sciences': { band: '#173f33' },
  'economics-business': { band: '#4a1b29' },
  'social-sciences': { band: '#232a5c' },
  'education-humanities': { band: '#4a3510' },
  multidisciplinary: { band: '#10263b' },
};

const defaultTitle: Record<Language, string> = { uz: 'Ko‘p tarmoqli tadqiqotlar', en: 'Multidisciplinary research', ru: 'Междисциплинарные исследования' };

/**
 * Subject-collection cover: the same classic layout, with the field's colours,
 * its name over the artwork and the field's articles in the issue.
 */
export function subjectCoverSvg(
  subjectId: string,
  issue: Issue | undefined,
  settings: Pick<JournalSettings, 'journal_name' | 'publisher' | 'issn_online' | 'issn_print'>,
  lang: Language = 'uz',
  articles: CoverArticle[] = [],
): string {
  const subject = findSubject(subjectId);
  const theme = themes[subject?.id || ''] || themes.multidisciplinary;
  const t = coverCopy(lang);
  const title = subject?.labels[lang] || subject?.labels.uz || defaultTitle[lang] || defaultTitle.uz;
  const edition = issue ? t.edition(issue.volume, issue.issue_number) : t.collection;
  const year = issue ? String(issue.year) : '';
  const photo = subject && coverPhotos.includes(subject.id) ? subject.id : 'multidisciplinary';
  return `${paper(`${settings.journal_name} — ${title}`)}
${masthead(settings, lang, theme.band, edition, year)}
${artPanel(theme, photo, lang, { label: t.collection, title }, artBottom(articles.length > 0))}
${articleList(t.inCollection, articles, lang, { label: t.scope, body: subjectScope(subject?.id || 'multidisciplinary', lang) })}
${footer(settings, lang, theme.band)}
</svg>`;
}
