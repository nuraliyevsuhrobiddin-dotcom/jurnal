import { NextRequest, NextResponse } from 'next/server';
import { getIssueById, getJournalSettings } from '@/lib/db';
import { issueCoverSvg } from '@/lib/issues/cover-art';
import type { Language } from '@/types/journal';

export const runtime = 'nodejs';

/** The generated issue cover as SVG; its text is vector outlines, so no fonts are needed. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/i.test(id)) return new NextResponse(null, { status: 404 });
  const issue = await getIssueById(id);
  if (!issue) return new NextResponse(null, { status: 404 });
  const requested = request.nextUrl.searchParams.get('lang');
  const lang: Language = requested === 'en' || requested === 'ru' ? requested : 'uz';
  const svg = issueCoverSvg(issue, await getJournalSettings(), lang);
  return new NextResponse(svg, { headers: {
    'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  } });
}
