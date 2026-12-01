export const DEFAULT_SITE_URL = 'https://agmjoural.uz';
export const SITE_URL = new URL(process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL).origin;
export function siteUrl(path = '/') { return new URL(path, SITE_URL).toString(); }
/** Configured public address without a trailing slash, read when called. */
export function siteBase() { return (process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL).replace(/\/$/, ''); }
