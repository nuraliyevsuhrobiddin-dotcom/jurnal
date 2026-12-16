import { describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { NextRequest } from 'next/server';
import { issueCoverSrc, usesGeneratedCover } from '@/lib/issues/cover-source';
import { issueCoverSvg } from '@/lib/issues/cover-art';
import { subjectCoverSvg } from '@/lib/issues/subject-cover-art';
import { subjectCollections } from '@/lib/subjects';
import { journalStore } from '@/lib/data-store';
import { coverArticles } from '@/lib/issues/cover-render';
import { GET } from '@/app/api/issues/[id]/cover/route';

vi.mock('@/lib/db', () => ({
  getIssueById: vi.fn(async (id: string) => journalStore.issues.find(issue => issue.id === id) || null),
  getJournalSettings: vi.fn(async () => journalStore.settings),
  getPublishedArticles: vi.fn(async ({ issueId }: { issueId: string }) => journalStore.articles.filter(article => article.issue_id === issueId)),
}));

const id = 'e5f85442-c09c-4268-9c2f-18888796de29';

describe('Issue cover source', () => {
  it('uses the generated cover unless editors uploaded their own artwork', () => {
    expect(usesGeneratedCover({ id, cover_image_url: undefined })).toBe(true);
    expect(usesGeneratedCover({ id, cover_image_url: '/images/issue-cover-default.svg' })).toBe(true);
    expect(usesGeneratedCover({ id, cover_image_url: '/images/issue-1-cover.png' })).toBe(true);
    expect(usesGeneratedCover({ id, cover_image_url: '/images/issues/agm-2026-v1-n1.png' })).toBe(true);
    // The launch script stored its cover under the issue's own id.
    expect(usesGeneratedCover({ id, cover_image_url: `https://x.supabase.co/storage/v1/object/public/journal-covers/issues/${id}.png` })).toBe(true);
    // Admin uploads get a random id and stay as uploaded.
    expect(usesGeneratedCover({ id, cover_image_url: 'https://x.supabase.co/storage/v1/object/public/journal-covers/issues/0b8f2c1e-4d6a-4f3b-9a1c-2e5d7f9a1b3c.png' })).toBe(false);
    expect(usesGeneratedCover({ id, cover_image_url: 'https://cdn.example.org/cover.jpg' })).toBe(false);
    expect(issueCoverSrc({ id, cover_image_url: undefined }, 'en')).toBe(`/api/issues/${id}/cover?lang=en&w=480&v=6`);
    expect(issueCoverSrc({ id, cover_image_url: undefined }, 'uz', 1200)).toContain('&w=1200&');
    expect(issueCoverSrc({ id, cover_image_url: ' https://cdn.example.org/cover.jpg ' }, 'uz')).toBe('https://cdn.example.org/cover.jpg');
  });
});

describe('Generated covers', () => {
  const settings = journalStore.settings;
  const issue = journalStore.issues[0];

  it('draws all text as outlines, so a server without fonts renders them unchanged', async () => {
    const covers = [
      ...(['uz', 'en', 'ru'] as const).map(lang => issueCoverSvg(issue, settings, lang)),
      ...subjectCollections.map(subject => subjectCoverSvg(subject.id, issue, settings, 'ru')),
      subjectCoverSvg('unknown-subject', undefined, settings, 'en'),
    ];
    for (const svg of covers) {
      expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 1200 1697"/);
      expect(svg).not.toContain('<text');
      expect(svg.length).toBeLessThan(2_500_000);
    }
    const png = await sharp(Buffer.from(covers[0])).png().toBuffer();
    expect((await sharp(png).metadata()).width).toBe(1200);
  }, 30000);

  it('varies the artwork between issues and lists the issue articles', () => {
    expect(issueCoverSvg({ volume: 1, issue_number: 1, year: 2026 }, settings))
      .not.toBe(issueCoverSvg({ volume: 1, issue_number: 2, year: 2026 }, settings));
    const articles = [{ title: 'Ta’lim tizimida raqamli texnologiyalar', authors: ['normengov jo‘rabek'] }];
    expect(issueCoverSvg(issue, settings, 'uz', articles)).not.toBe(issueCoverSvg(issue, settings, 'uz'));
    expect(coverArticles(journalStore.articles.filter(article => article.issue_id === issue.id)).every(item => item.title && item.authors.length)).toBe(true);
  });

  it('serves the cover of an existing issue only', async () => {
    const ok = await GET(new NextRequest(`http://localhost/api/issues/${issue.id}/cover?lang=ru`), { params: Promise.resolve({ id: issue.id }) });
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('image/webp');
    expect(ok.headers.get('cache-control')).toContain('s-maxage');
    expect((await sharp(Buffer.from(await ok.arrayBuffer())).metadata()).width).toBe(720);
    const small = await GET(new NextRequest(`http://localhost/api/issues/${issue.id}/cover?w=320`), { params: Promise.resolve({ id: issue.id }) });
    expect((await sharp(Buffer.from(await small.arrayBuffer())).metadata()).width).toBe(320);
    const missing = await GET(new NextRequest(`http://localhost/api/issues/${id}/cover`), { params: Promise.resolve({ id }) });
    expect(missing.status).toBe(404);
    const invalid = await GET(new NextRequest('http://localhost/api/issues/x/cover'), { params: Promise.resolve({ id: '../x' }) });
    expect(invalid.status).toBe(404);
  });
});
