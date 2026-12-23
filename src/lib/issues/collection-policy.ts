import type { Language } from '@/types/journal';

/**
 * Published articles appear on the site immediately (editorial decision, 2026-12-21).
 * This threshold only gates downloading a subject collection as one combined PDF.
 */
export const MIN_COLLECTION_ARTICLES = 25;

export function collectionPolicyMessage(lang: Language) {
  if (lang === 'en') return `Articles appear on the site as soon as they are published. A subject collection of an issue can be downloaded as one PDF once it has ${MIN_COLLECTION_ARTICLES} published articles; after that it stays available.`;
  if (lang === 'ru') return `Статьи появляются на сайте сразу после публикации. Тематическую коллекцию выпуска можно скачать одним PDF, когда в ней будет ${MIN_COLLECTION_ARTICLES} опубликованных статей; после этого она остаётся доступной.`;
  return `Maqolalar nashr qilinishi bilan saytda ko‘rinadi. Jurnal sonidagi yo‘nalish to‘plamini bitta PDF qilib yuklab olish unda ${MIN_COLLECTION_ARTICLES} ta nashr etilgan maqola yig‘ilgach ochiladi va keyin yopilmaydi.`;
}

export function collectionPendingMessage(lang: Language, count: number) {
  if (lang === 'en') return `Collection download opens at ${MIN_COLLECTION_ARTICLES} published articles (${count}/${MIN_COLLECTION_ARTICLES}).`;
  if (lang === 'ru') return `PDF будет доступен после публикации ${MIN_COLLECTION_ARTICLES} статей (${count}/${MIN_COLLECTION_ARTICLES}).`;
  return `To‘plamni yuklab olish ${MIN_COLLECTION_ARTICLES} ta maqola nashr qilingach ochiladi (${count}/${MIN_COLLECTION_ARTICLES}).`;
}
