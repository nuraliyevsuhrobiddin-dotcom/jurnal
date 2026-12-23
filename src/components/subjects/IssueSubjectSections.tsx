import { MIN_COLLECTION_ARTICLES, collectionPendingMessage } from '@/lib/issues/collection-policy';
import Link from 'next/link';
import { subjectCollections, resolveSubjectId, subjectLabel } from '@/lib/subjects';
import type { Article, Issue, Language } from '@/types/journal';
import { ArticleCard } from '@/components/article/ArticleCard';
import { SubjectCover } from './SubjectCover';
import styles from './subjects.module.css';

export function IssueSubjectSections({ articles, issue, lang, releasedSubjectIds = [] }: { articles: Article[]; issue: Issue; lang: Language; releasedSubjectIds?: string[] }) {
  const labels = lang === 'en'
    ? { collection: 'Subject collection', browse: 'Explore this collection', download: 'Download collection PDF', count: 'articles', edition: (v: number, n: number, y: number) => `Vol. ${v} / No. ${n} / ${y}` }
    : lang === 'ru'
    ? { collection: 'Тематическая коллекция', browse: 'Открыть коллекцию', download: 'Скачать PDF коллекции', count: 'статей', edition: (v: number, n: number, y: number) => `Том ${v} / Выпуск ${n} / ${y}` }
    : { collection: 'Mavzuli to‘plam', browse: 'To‘plamni ko‘rish', download: 'Yo‘nalish to‘plami PDF', count: 'maqola', edition: (v: number, n: number, y: number) => `Jild ${v} / Son ${n} / ${y}` };

  return <div className={styles.issueSections}>{subjectCollections.map(subject => {
    const papers = articles.filter(article => resolveSubjectId(article) === subject.id);
    if (!papers.length) return null;
    const released = releasedSubjectIds.includes(subject.id) || papers.length >= MIN_COLLECTION_ARTICLES;
    const href = `/${lang}/subjects/${subject.id}?issue=${issue.id}`;
    return <section key={subject.id} className={styles.issueSection}>
      <div className={styles.sectionTop}>
        <Link href={href}>
          <SubjectCover subjectId={subject.id} issueId={issue.id} alt={`AGM Journal — ${subjectLabel(subject.id, lang)}`} lang={lang} />
        </Link>
        <div>
          <p className={styles.eyebrow}>{labels.collection}</p>
          <h3><Link href={href}>{subjectLabel(subject.id, lang)}</Link></h3>
          <p>{papers.length} {lang === 'en' && papers.length === 1 ? 'article' : labels.count} · {labels.edition(issue.volume, issue.issue_number, issue.year)}</p>
          <div className={styles.sectionLinks}>
            <Link href={href}>{labels.browse} &rarr;</Link>
            {released ? <a href={`/api/issues/${issue.id}/pdf?subject=${subject.id}&lang=${lang}`}>{labels.download} &darr;</a> : <span role="status">{collectionPendingMessage(lang, papers.length)}</span>}
          </div>
        </div>
      </div>
      {/* Articles are listed as soon as they are published; only the collection PDF waits for the threshold. */}
      <div className={styles.articles}>{papers.map(article => <ArticleCard key={article.id} article={article} lang={lang} />)}</div>
    </section>;
  })}</div>;
}
