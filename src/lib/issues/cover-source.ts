import type { Issue, Language } from '@/types/journal';

export const DEFAULT_ISSUE_COVER = '/images/issue-cover-default.svg';
/** Bump when the generated cover design changes, so browsers fetch the new one. */
export const COVER_VERSION = 5;

/**
 * True when an issue shows the journal's generated cover rather than uploaded
 * artwork: no cover, the default placeholder, a retired built-in image, or the
 * PNG the launch script stored under the issue's own id. Uploads made in the
 * admin panel are stored under a random id and are always kept as they are.
 */
export function usesGeneratedCover(issue: Pick<Issue, 'id' | 'cover_image_url'>) {
  const url = issue.cover_image_url?.trim();
  if (!url || url === DEFAULT_ISSUE_COVER) return true;
  if (/^\/images\/(?:issue-\d+-cover|issues\/agm-\d{4}-v\d+-n\d+)\.png$/i.test(url)) return true;
  return /^[a-f0-9-]{36}$/i.test(issue.id) && new RegExp(`/journal-covers/issues/${issue.id}\\.png(?:[?#]|$)`, 'i').test(url);
}

/** The image URL to display for an issue cover; generated covers come in 320, 480, 720 or 1200 px. */
export function issueCoverSrc(issue: Pick<Issue, 'id' | 'cover_image_url'>, lang: Language, width = 480) {
  return usesGeneratedCover(issue) ? `/api/issues/${issue.id}/cover?lang=${lang}&w=${width}&v=${COVER_VERSION}` : issue.cover_image_url!.trim();
}
