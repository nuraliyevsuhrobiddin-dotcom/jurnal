import { NextRequest, NextResponse } from 'next/server';
import { getIssueById, getJournalSettings, getPublishedArticles } from '@/lib/db';
import { issueCoverSvg } from '@/lib/issues/cover-art';
import { coverArticles, coverImageResponse, coverWidth } from '@/lib/issues/cover-render';
import type { Language } from '@/types/journal';

export const runtime = 'nodejs';

/** The generated issue cover as WebP; ?w= chooses 320, 480, 720 or 1200 px. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/i.test(id)) return new NextResponse(null, { status: 404 });
  const issue = await getIssueById(id);
  if (!issue) return new NextResponse(null, { status: 404 });
  const requested = request.nextUrl.searchParams.get('lang');
  const lang: Language = requested === 'en' || requested === 'ru' ? requested : 'uz';
  const [settings, articles] = await Promise.all([getJournalSettings(), getPublishedArticles({ issueId: issue.id })]);
  return coverImageResponse(issueCoverSvg(issue, settings, lang, coverArticles(articles)), coverWidth(request.nextUrl.searchParams.get('w')));
}
