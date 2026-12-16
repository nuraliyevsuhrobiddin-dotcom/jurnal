import type { Issue, JournalSettings, Language } from '@/types/journal';
import { subjectCollections, subjectLabel } from '@/lib/subjects';
import { articleList, artBottom, artPanel, coverCopy, footer, masthead, paper, type CoverArticle, type CoverTheme } from './cover-kit';

const theme: CoverTheme = { band: '#10263b' };

// Issue 1 shows the Earth; later issues rotate through the other photographs so
// that neighbouring covers in the archive look different.
const rotation = ['issue', 'natural-sciences', 'multidisciplinary', 'engineering-technology', 'medicine-life-sciences', 'education-humanities', 'economics-business', 'social-sciences'];

/**
 * Issue cover in the journal's classic academic style: masthead band, a
 * public-domain photograph with its credit, the issue's published articles and
 * the publisher. Without articles it lists the research fields instead.
 */
export function issueCoverSvg(
  issue: Pick<Issue, 'volume' | 'issue_number' | 'year'>,
  settings: Pick<JournalSettings, 'journal_name' | 'publisher' | 'issn_online' | 'issn_print'>,
  lang: Language = 'uz',
  articles: CoverArticle[] = [],
) {
  const t = coverCopy(lang);
  const photo = rotation[Math.abs((issue.volume - 1) * 6 + issue.issue_number - 1) % rotation.length];
  const fields = subjectCollections.map(subject => subjectLabel(subject.id, lang)).join(' · ');
  return `${paper(`${settings.journal_name} — ${issue.year}, ${issue.volume}/${issue.issue_number}`)}
${masthead(settings, lang, theme.band, t.edition(issue.volume, issue.issue_number), String(issue.year))}
${artPanel(theme, photo, lang, undefined, artBottom(articles.length > 0))}
${articleList(t.inIssue, articles, lang, { label: t.fields, body: fields })}
${footer(settings, lang, theme.band)}
</svg>`;
}
