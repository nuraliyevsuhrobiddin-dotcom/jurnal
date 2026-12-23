import type { Article } from '@/types/journal';

// The journal owner confirmed this author's full name on 2026-12-23. Here,
// XXX is part of the supplied name, not an unresolved editorial placeholder.
const confirmedNamesWithXxx = new Map<string, Set<string>>([
  ['submitted-3c6c3d3c-c683-4233-a872-5b794d746717', new Set(["normengov jo'rabek xxx"])],
]);

/** Basic completeness checks: staff must still verify identity and scientific quality. */
export function internationalMetadataGaps(article: Article, requireEnglish = false): string[] {
  const gaps: string[] = [];
  const confirmedNames = confirmedNamesWithXxx.get(article.slug);
  if (article.authors?.some(author => /(?:^|\s)X{3,}(?:\s|$)/i.test(author.full_name)
    && !confirmedNames?.has(author.full_name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en')))) {
    gaps.push('Muallifning tasdiqlangan to‘liq ismi (XXX o‘rniga)');
  }
  // Foreign language metadata is only required if the article is in English,
  // or if explicitly requested. Non-English articles use their own language metadata.
  if (article.original_language === 'en' || requireEnglish) {
    if (!article.title_en?.trim()) gaps.push('Inglizcha sarlavha');
    if (!article.abstract_en?.trim()) gaps.push('Inglizcha annotatsiya');
    if (!article.keywords_en?.some(keyword => keyword.trim())) gaps.push('Inglizcha kalit so‘zlar');
  }
  return gaps;
}
