import sharp from 'sharp';
import type { Article } from '@/types/journal';
import { resolveSubjectId } from '@/lib/subjects';
import { orderIssueArticles } from './article-order';
import type { CoverArticle } from './cover-kit';

/** Published articles of an issue (optionally one field) in page order, as cover lines. */
export function coverArticles(articles: Article[], subjectId?: string): CoverArticle[] {
  return orderIssueArticles(articles.filter(article => article.status === 'published' && (!subjectId || resolveSubjectId(article) === subjectId)))
    .map(article => ({
      title: article[`title_${article.original_language}`] || article.title_uz,
      authors: [...(article.authors || [])].sort((a, b) => a.order_index - b.order_index).map(author => author.full_name),
    }));
}

export const COVER_WIDTHS = [320, 480, 720, 1200] as const;
export function coverWidth(value: string | null) {
  const width = Number(value);
  return (COVER_WIDTHS as readonly number[]).includes(width) ? width : 720;
}

/**
 * The cover artwork has thousands of strokes, too heavy to send as SVG; it is
 * rasterised once per size and cached by the CDN for an hour.
 */
export async function coverImageResponse(svg: string, width: number) {
  const image = await sharp(Buffer.from(svg)).resize(width).webp({ quality: 84 }).toBuffer();
  return new Response(new Uint8Array(image), { headers: {
    'Content-Type': 'image/webp', 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
  } });
}
