import { describe, expect, it } from 'vitest';
import { journalStore } from '@/lib/data-store';
import { getCatalogArticles, getArticleBySlug } from '@/lib/db';
import { getArticlePage } from '@/lib/article-page';
import { collectionPolicyMessage, MIN_COLLECTION_ARTICLES } from '@/lib/issues/collection-policy';
import type { Article } from '@/types/journal';

function papers(count: number, prefix: string, overrides: Partial<Article> = {}): Article[] {
  return Array.from({ length: count }, (_, index) => ({
    ...journalStore.articles[0], status: 'published', issue_id: 'issue-a',
    subject_id: 'natural-sciences', ...overrides, id: `${prefix}-${index}`, slug: `${prefix}-${index}`,
  }));
}

describe('Published articles and subject collections', () => {
  it('lists every published article as soon as it is published and keeps drafts hidden', async () => {
    const saved = journalStore.articles;
    const natural = papers(3, 'natural').map((article, index) => ({ ...article, title_uz: index === 0 ? 'Unique search result' : 'Other research' }));
    const social = papers(2, 'social', { issue_id: 'issue-b', subject_id: 'social-sciences', publication_date: '2099-01-01' });
    const draft = papers(1, 'draft', { status: 'draft' });
    journalStore.articles = [...natural, ...social, ...draft];
    try {
      // Far below the 25-article threshold, yet all five published articles are listed.
      expect(await getCatalogArticles()).toHaveLength(5);
      expect(await getCatalogArticles({ query: 'Unique search result' })).toHaveLength(1);
      expect((await getCatalogArticles({ limit: 2 })).map(article => article.issue_id)).toEqual(['issue-b', 'issue-b']);
      expect((await getArticlePage({ subject: 'natural-sciences' })).total).toBe(3);
      expect((await getArticlePage({ subject: 'social-sciences' })).total).toBe(2);
      expect((await getArticlePage({ issueId: 'issue-b' })).total).toBe(2);
      expect(await getArticleBySlug('natural-1')).not.toBeNull();
      expect(await getArticleBySlug('draft-0')).toBeNull();
    } finally {
      journalStore.articles = saved;
    }
  });

  it('explains that only the combined PDF waits for the threshold', () => {
    expect(MIN_COLLECTION_ARTICLES).toBe(25);
    expect(collectionPolicyMessage('uz')).toContain('nashr qilinishi bilan saytda ko‘rinadi');
    expect(collectionPolicyMessage('en')).toContain('as soon as they are published');
    expect(collectionPolicyMessage('ru')).toContain('сразу после публикации');
  });
});
