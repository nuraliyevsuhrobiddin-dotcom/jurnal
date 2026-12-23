import { getCatalogArticles } from './db';
import { createServerClient } from './supabase/server';
import { findSubject, matchesSubject } from './subjects';
import type { Article } from '@/types/journal';
import { normalizeRemoteArticle } from './remote-db';

export async function getArticlePage(options: { query?: string; issueId?: string; subject?: string; page?: string }) {
  const requested = Number(options.page || 1);
  const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, 100000) : 1;
  const size = 12;
  const subject = findSubject(options.subject);
  const from = (page - 1) * size;
  const query = (options.query || '').trim().slice(0, 300);
  const client = createServerClient();
  // A malformed issue id in the URL matches nothing instead of failing the uuid column.
  if (client && options.issueId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(options.issueId)) return { articles: [], total: 0, page, size };
  // Every published article is listed (no collection threshold). Without a search term
  // the database pages the list; a search reads published articles and filters them here.
  if (client && !query) {
    let builder = client.from('articles').select('*, authors:article_authors(*), issue:issues(*)', { count: 'exact' }).eq('status', 'published');
    if (options.issueId) builder = builder.eq('issue_id', options.issueId);
    if (subject) builder = builder.eq('subject_id', subject.id);
    const { data, error, count } = await builder.order('publication_date', { ascending: false, nullsFirst: false }).order('id').range(from, from + size - 1);
    if (error) throw new Error('Katalogni o‘qib bo‘lmadi.');
    return { articles: (data as Article[]).map(normalizeRemoteArticle), total: count ?? data.length, page, size };
  }
  const all = await getCatalogArticles({ query, issueId: options.issueId });
  const filtered = subject ? all.filter(article => matchesSubject(article, subject)) : all;
  return { articles: filtered.slice(from, from + size), total: filtered.length, page, size };
}

export async function getAdminArticlePage(options: { query?: string; status?: string; page?: string }) {
  const number = Number(options.page || 1);
  const page = Number.isSafeInteger(number) && number > 0 ? Math.min(number, 100000) : 1;
  const size = 20;
  const client = createServerClient();
  if (client) {
    const { data, error } = await client.rpc('admin_article_page', {
      search_query: (options.query || '').slice(0, 300), selected_issue: null,
      selected_status: options.status || null, subject_terms: [], page_number: page, page_size: size,
    });
    if (error) throw new Error('Apply migration 008 before using the article catalog.');
    return { articles: (data.items as Article[]).map(normalizeRemoteArticle), total: Number(data.total), page, size };
  }
  const { getAllArticlesAdmin } = await import('./db');
  const all = await getAllArticlesAdmin();
  const query = (options.query || '').toLocaleLowerCase();
  const filtered = all.filter(article => (!options.status || article.status === options.status) && (!query ||
    [article.title_uz, article.title_en, article.title_ru, ...(article.authors || []).map(author => author.full_name)].some(text => text?.toLocaleLowerCase().includes(query))));
  return { articles: filtered.slice((page - 1) * size, page * size), total: filtered.length, page, size };
}
