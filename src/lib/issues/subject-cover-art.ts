import type { Issue, JournalSettings, Language } from '@/types/journal';
import { findSubject, subjectScope } from '@/lib/subjects';
import { articleList, artBottom, artPanel, coverCopy, footer, masthead, paper, seedOf, type CoverArticle, type CoverTheme } from './cover-kit';

// Each field has its own band colour and artwork palette.
const themes: Record<string, CoverTheme> = {
  'natural-sciences': { band: '#0f3b3e', art: ['#1d6f6a', '#3fb3a3', '#86d4c2', '#c9a45c', '#e8d9a0'] },
  'engineering-technology': { band: '#132a4d', art: ['#2a4f8a', '#4f86c6', '#94bde6', '#c9a45c', '#e7eef8'] },
  'medicine-life-sciences': { band: '#173f33', art: ['#2f7a5c', '#5fae7f', '#ace0a8', '#c9a45c', '#f0e6c8'] },
  'economics-business': { band: '#4a1b29', art: ['#8a3346', '#c45a5a', '#ecb699', '#c9a45c', '#f3dcc8'] },
  'social-sciences': { band: '#232a5c', art: ['#3d4aa0', '#6c78d0', '#b6c0f4', '#c9a45c', '#e9ecff'] },
  'education-humanities': { band: '#4a3510', art: ['#8a5a1c', '#c98a3a', '#e9c46a', '#f4e1a6', '#7fb3a8'] },
  multidisciplinary: { band: '#10263b', art: ['#2f8f9d', '#5fc3c0', '#c9a45c', '#e07a5f', '#d6eef0'] },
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
  const seed = seedOf(`${subject?.id || 'multidisciplinary'}:${issue?.id || ''}`);
  return `${paper(`${settings.journal_name} — ${title}`)}
${masthead(settings, lang, theme.band, edition, year)}
${artPanel(theme, seed, { label: t.collection, title }, artBottom(articles.length > 0))}
${articleList(t.inCollection, articles, lang, { label: t.scope, body: subjectScope(subject?.id || 'multidisciplinary', lang) })}
${footer(settings, lang, theme.band)}
</svg>`;
}
