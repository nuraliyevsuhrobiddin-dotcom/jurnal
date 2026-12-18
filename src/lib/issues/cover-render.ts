import sharp from 'sharp';

export const COVER_WIDTHS = [320, 480, 720, 1200] as const;
export function coverWidth(value: string | null) {
  const width = Number(value);
  return (COVER_WIDTHS as readonly number[]).includes(width) ? width : 720;
}

/**
 * Covers are rasterised once per size (a photograph plus outlined text is too
 * heavy to send as SVG) and cached by the CDN for an hour.
 */
export async function coverImageResponse(svg: string, width: number) {
  const image = await sharp(Buffer.from(svg)).resize(width).webp({ quality: 84 }).toBuffer();
  return new Response(new Uint8Array(image), { headers: {
    'Content-Type': 'image/webp', 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
  } });
}
