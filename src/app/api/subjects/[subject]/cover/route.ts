import { NextRequest, NextResponse } from 'next/server';
import { findSubject } from '@/lib/subjects';
import { getIssueById, getJournalSettings } from '@/lib/db';
import { subjectCoverSvg } from '@/lib/issues/subject-cover-art';
import { coverImageResponse, coverWidth } from '@/lib/issues/cover-render';
import type { Language } from '@/types/journal';

export const runtime = 'nodejs';

/** A subject-collection cover as WebP; ?w= chooses 320, 480, 720 or 1200 px. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ subject: string }> }) {
  const { subject } = await params;
  if (!findSubject(subject)) return new NextResponse(null, { status: 404 });
  const issueId = request.nextUrl.searchParams.get('issue');
  if (issueId && !/^[a-f0-9-]{36}$/i.test(issueId)) return new NextResponse(null, { status: 404 });
  const issue = issueId ? await getIssueById(issueId) : undefined;
  if (issueId && !issue) return new NextResponse(null, { status: 404 });
  const rawLang = request.nextUrl.searchParams.get('lang') || 'uz';
  const lang: Language = ['uz', 'ru', 'en'].includes(rawLang) ? (rawLang as Language) : 'uz';
  const svg = subjectCoverSvg(subject, issue || undefined, await getJournalSettings(), lang);
  return coverImageResponse(svg, coverWidth(request.nextUrl.searchParams.get('w')));
}
