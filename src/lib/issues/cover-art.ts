import type { Issue, JournalSettings, Language } from '@/types/journal';
import { subjectCollections, subjectLabel } from '@/lib/subjects';
import { articleList, artBottom, artPanel, coverCopy, footer, masthead, paper, type CoverArticle, type CoverTheme } from './cover-kit';

const theme: CoverTheme = { band: '#10263b', art: ['#2f8f9d', '#5fc3c0', '#c9a45c', '#e07a5f'] };

/**
 * Issue cover in the journal's classic academic style: masthead band, a
 * generative artwork unique to the issue, the issue's published articles and
 * the journal seal. Without articles it lists the research fields instead.
 */
export function issueCoverSvg(
  issue: Pick<Issue, 'volume' | 'issue_number' | 'year'>,
  settings: Pick<JournalSettings, 'journal_name' | 'publisher' | 'issn_online' | 'issn_print'>,
  lang: Language = 'uz',
  articles: CoverArticle[] = [],
) {
  const t = coverCopy(lang);
  const seed = issue.year * 1000 + issue.volume * 97 + issue.issue_number * 31;
  const fields = subjectCollections.map(subject => subjectLabel(subject.id, lang)).join(' · ');
  return `${paper(`${settings.journal_name} — ${issue.year}, ${issue.volume}/${issue.issue_number}`)}
${masthead(settings, lang, theme.band, t.edition(issue.volume, issue.issue_number), String(issue.year))}
${artPanel(theme, seed, undefined, artBottom(articles.length > 0))}
${articleList(t.inIssue, articles, lang, { label: t.fields, body: fields })}
${footer(settings, lang, theme.band)}
</svg>`;
}
