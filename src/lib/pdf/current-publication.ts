import { createHash } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import type { Article, JournalSettings } from '@/types/journal';
import { readManuscript } from '@/lib/manuscript-storage';
import { manuscriptToPdf } from './manuscript-conversion';
import { assemblePublicationPdf, ensurePublicationLayout } from './generator';
import { PUBLICATION_DESIGN, PUBLICATION_SOURCE_LAYOUT, hasPdfKeyword, publicationCoverHash } from './publication-design';
import { readDeliveryPdf, saveDeliveryPdf } from './storage';

const rebuiltPdfs = new Map<string, Uint8Array>();
function remember(key: string, bytes: Uint8Array) {
  rebuiltPdfs.delete(key);
  rebuiltPdfs.set(key, bytes);
  while (rebuiltPdfs.size > 8) rebuiltPdfs.delete(rebuiltPdfs.keys().next().value!);
  return bytes;
}

/**
 * Upgrade older PDF-source publications on delivery. Their stored output has a
 * generated metadata cover, while a saved PDF source contains the same title,
 * abstract and keywords. Rebuild from the original source. DOCX conversion
 * removes repeated metadata before adding its current editorial cover.
 *
 * A rebuild is kept in memory and in hosted storage, keyed by everything it
 * depends on, so each article is typeset once per change or deployment rather
 * than on every download.
 */
export async function prepareCurrentPublicationPdf(article: Article, settings: JournalSettings, bytes: Uint8Array) {
  let pdf: PDFDocument;
  try { pdf = await PDFDocument.load(bytes); }
  catch { return ensurePublicationLayout(article, settings, bytes); }
  const keywords = pdf.getKeywords() || '';
  const manuscriptId = article.manuscript_file_url?.match(/^\/api\/admin\/manuscripts\/([a-f0-9-]{36})$/i)?.[1];
  if (!keywords.includes('AGM_FULL_ARTICLE_V2') || !manuscriptId) return ensurePublicationLayout(article, settings, bytes);

  // Built from the manuscript by the current code for the same visible record:
  // a rebuild would produce this file again, so serve the stored version as is.
  const bodyPages = Number(keywords.match(/(?:^|\s)AGM_BODY_PAGES:(\d+)(?:\s|$)/)?.[1]);
  const coverHash = Number.isSafeInteger(bodyPages) && bodyPages > 0 ? publicationCoverHash(article, settings, bodyPages) : '';
  if (coverHash && hasPdfKeyword(keywords, PUBLICATION_SOURCE_LAYOUT) && hasPdfKeyword(keywords, PUBLICATION_DESIGN)
    && hasPdfKeyword(keywords, `AGM_COVER_HASH:${coverHash}`)) return bytes;

  const deployment = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || '';
  const cacheKey = createHash('sha256').update(JSON.stringify([
    PUBLICATION_SOURCE_LAYOUT, deployment, article.id, article.updated_at, article.pdf_storage_path || '', manuscriptId, coverHash, settings,
  ])).digest('hex');
  const cached = rebuiltPdfs.get(cacheKey);
  if (cached) return remember(cacheKey, cached);
  const stored = await readDeliveryPdf(article.id, cacheKey).catch(() => null);
  if (stored) return remember(cacheKey, stored);

  let manuscript: Awaited<ReturnType<typeof readManuscript>>;
  try { manuscript = await readManuscript(manuscriptId); } catch { return ensurePublicationLayout(article, settings, bytes); }
  if (!manuscript) return ensurePublicationLayout(article, settings, bytes);
  let rebuilt: Uint8Array;
  try {
    const source = await manuscriptToPdf(manuscript.bytes, manuscript.metadata.extension, settings, article);
    rebuilt = manuscript.metadata.extension === 'pdf'
      ? await assemblePublicationPdf(article, settings, source)
      : source;
  } catch { return ensurePublicationLayout(article, settings, bytes); }
  // Readers still get the PDF when the delivery copy cannot be stored.
  await saveDeliveryPdf(article.id, cacheKey, rebuilt).catch(error => console.error('Delivery PDF cache:', error));
  return remember(cacheKey, rebuilt);
}
