import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { PDFDocument } from 'pdf-lib';
import { PATCH } from '@/app/api/admin/articles/[id]/route';
import { journalStore } from '@/lib/data-store';
import { getArticleById, getPublishedArticles, updateArticle, updateArticleStatus } from '@/lib/db';
import { readManuscript } from '@/lib/manuscript-storage';
import { saveArticlePdf } from '@/lib/pdf/storage';
import { manuscriptToPdf } from '@/lib/pdf/manuscript-conversion';
import { IssuePageConflictError } from '@/lib/publication-ready';
import { ArticleConflictError, ArticlePageConflictError } from '@/lib/remote-db';
import type { Article } from '@/types/journal';

vi.mock('next/server', async original => ({ ...await original<typeof import('next/server')>(), after: vi.fn() }));
vi.mock('@/lib/admin-access', () => ({ adminAccess: async () => null }));
vi.mock('@/lib/db', () => ({
  getArticleById: vi.fn(), updateArticle: vi.fn(), updateArticleStatus: vi.fn(),
  getPublishedArticles: vi.fn(), getJournalSettings: vi.fn(async () => journalStore.settings), deleteArticle: vi.fn(),
}));
vi.mock('@/lib/manuscript-storage', () => ({ readManuscript: vi.fn() }));
vi.mock('@/lib/pdf/storage', () => ({ saveArticlePdf: vi.fn(async () => 'article/new.pdf'), readArticlePdf: vi.fn() }));
vi.mock('@/lib/pdf/manuscript-conversion', () => ({ manuscriptToPdf: vi.fn(), publicationBodyPageCount: vi.fn(() => 3) }));
vi.mock('@/lib/publication-notifications', () => ({ queueArticleNotifications: async () => [] }));
vi.mock('@/lib/notifications', () => ({ mailConfigured: () => false, drainNotificationQueue: vi.fn() }));

const manuscriptId = '01234567-89ab-4cde-8fab-0123456789ab';
const approved: Article = {
  ...journalStore.articles[0], status: 'approved', page_first: 1, page_last: 3,
  manuscript_file_url: `/api/admin/manuscripts/${manuscriptId}`,
};
// Another article in the same issue already occupies pages 1–10.
const occupant: Article = { ...journalStore.articles[0], id: 'c3333333-3333-3333-3333-333333333333', status: 'published', page_first: 1, page_last: 10 };

const patch = (body: object) => PATCH(
  new NextRequest(`http://localhost/api/admin/articles/${approved.id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  { params: Promise.resolve({ id: approved.id }) },
);

beforeEach(async () => {
  vi.clearAllMocks();
  const typeset = await PDFDocument.create();
  typeset.addPage();
  vi.mocked(manuscriptToPdf).mockResolvedValue(await typeset.save());
  vi.mocked(readManuscript).mockResolvedValue({
    metadata: { id: manuscriptId, name: 'paper.docx', extension: 'docx', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 1 },
    bytes: new Uint8Array([1]),
  });
  vi.mocked(getArticleById).mockResolvedValue(approved);
  vi.mocked(getPublishedArticles).mockResolvedValue([occupant]);
  vi.mocked(updateArticleStatus).mockResolvedValue({ ...approved, status: 'published', page_first: 11, page_last: 13 });
});

describe('Automatic page placement on publication', () => {
  it('keeps the editor’s other changes when it moves the article to free pages', async () => {
    vi.mocked(updateArticle)
      .mockRejectedValueOnce(new IssuePageConflictError('pages taken'))
      .mockResolvedValueOnce(approved);

    const response = await patch({ status: 'published', doi: '10.12345/agm.2026.7', publication_date: '2026-11-30', change_note: 'DOI qo‘shildi' });

    expect(response.status).toBe(200);
    const [id, saved] = vi.mocked(updateArticle).mock.calls[1];
    expect(id).toBe(approved.id);
    expect(saved).toMatchObject({
      doi: '10.12345/agm.2026.7', publication_date: '2026-11-30', change_note: 'DOI qo‘shildi',
      page_first: 11, page_last: 13, pdf_storage_path: 'article/new.pdf', pdf_url: `/api/articles/${approved.id}/pdf`,
    });
    expect(saved).not.toHaveProperty('status');
    expect(vi.mocked(manuscriptToPdf).mock.calls[0][3]).toMatchObject({ page_first: 11, doi: '10.12345/agm.2026.7' });
    expect(updateArticleStatus).toHaveBeenCalledWith(approved.id, 'published');
  });

  it('also places pages when the database exclusion constraint reports the overlap', async () => {
    vi.mocked(updateArticleStatus)
      .mockRejectedValueOnce(new ArticlePageConflictError('23P01'))
      .mockResolvedValueOnce({ ...approved, status: 'published', page_first: 11, page_last: 13 });
    vi.mocked(updateArticle).mockResolvedValueOnce(approved);

    const response = await patch({ action: 'change_status', status: 'published' });

    expect(response.status).toBe(200);
    expect(updateArticle).toHaveBeenCalledWith(approved.id, expect.objectContaining({ page_first: 11, page_last: 13 }));
    expect(updateArticleStatus).toHaveBeenLastCalledWith(approved.id, 'published');
  });

  it('never moves the pages of an article that is already published', async () => {
    vi.mocked(getArticleById).mockResolvedValue({ ...approved, status: 'published' });
    vi.mocked(updateArticle).mockRejectedValueOnce(new IssuePageConflictError('Bu sahifalar band'));

    const response = await patch({ page_first: 5, page_last: 7 });

    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe('Bu sahifalar band');
    expect(saveArticlePdf).not.toHaveBeenCalled();
  });

  it('reports a concurrent edit instead of treating it as a page overlap', async () => {
    vi.mocked(updateArticle).mockRejectedValueOnce(new ArticleConflictError('Maqola boshqa muharrir tomonidan yangilangan. Sahifani yangilang va qayta saqlang.'));

    const response = await patch({ status: 'published' });

    expect(response.status).toBe(409);
    expect(saveArticlePdf).not.toHaveBeenCalled();
  });
});
