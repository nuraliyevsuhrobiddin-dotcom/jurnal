import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { journalStore } from '@/lib/data-store';
import { readManuscript } from '@/lib/manuscript-storage';
import { assemblePublicationPdf, attachPublicationCover } from '@/lib/pdf/generator';
import { prepareCurrentPublicationPdf } from '@/lib/pdf/current-publication';
import { readDeliveryPdf, saveDeliveryPdf } from '@/lib/pdf/storage';
import type { Article } from '@/types/journal';

vi.mock('@/lib/manuscript-storage', () => ({ readManuscript: vi.fn() }));
vi.mock('@/lib/pdf/storage', async original => ({
  ...await original<typeof import('@/lib/pdf/storage')>(),
  readDeliveryPdf: vi.fn(async () => null), saveDeliveryPdf: vi.fn(async () => undefined),
}));

const manuscriptId = '01234567-89ab-4cde-8fab-0123456789ab';
async function sourcePdf() {
  const source = await PDFDocument.create();
  source.addPage().drawText('Original article metadata and research');
  return source.save();
}
function withSource(article: Article, sourceBytes: Uint8Array) {
  vi.mocked(readManuscript).mockResolvedValue({
    metadata: { id: manuscriptId, name: 'original.pdf', extension: 'pdf', contentType: 'application/pdf', size: sourceBytes.length },
    bytes: sourceBytes,
  });
  return article;
}

describe('current publication PDF delivery', () => {
  beforeEach(() => { vi.mocked(readManuscript).mockReset(); vi.mocked(readDeliveryPdf).mockClear(); vi.mocked(saveDeliveryPdf).mockClear(); });

  it('serves a publication built from its manuscript by the current code without rebuilding it', async () => {
    const article = { ...journalStore.articles[0], updated_at: '2026-11-30T10:00:00Z', manuscript_file_url: `/api/admin/manuscripts/${manuscriptId}` };
    const publication = await assemblePublicationPdf(article, journalStore.settings, await sourcePdf());

    expect(await prepareCurrentPublicationPdf(article, journalStore.settings, publication)).toBe(publication);
    expect(readManuscript).not.toHaveBeenCalled();
  });

  it('rebuilds once the visible record changes, then stores the copy for other server instances', async () => {
    const built = { ...journalStore.articles[0], updated_at: '2026-11-30T11:00:00Z', manuscript_file_url: `/api/admin/manuscripts/${manuscriptId}` };
    const sourceBytes = await sourcePdf();
    const publication = await assemblePublicationPdf(built, journalStore.settings, sourceBytes);
    const withDoi = withSource({ ...built, doi: '10.12345/agm.2026.9' }, sourceBytes);

    const delivered = await prepareCurrentPublicationPdf(withDoi, journalStore.settings, publication);

    expect(delivered).not.toBe(publication);
    expect(readManuscript).toHaveBeenCalledTimes(1);
    const [id, key, bytes] = vi.mocked(saveDeliveryPdf).mock.calls[0];
    expect(id).toBe(built.id);
    expect(key).toMatch(/^[a-f0-9]{64}$/);
    expect(bytes).toBe(delivered);
    expect(await prepareCurrentPublicationPdf(withDoi, journalStore.settings, publication)).toBe(delivered);
    expect(readManuscript).toHaveBeenCalledTimes(1);
  });

  it('uses a stored delivery copy instead of typesetting the manuscript again', async () => {
    const article = { ...journalStore.articles[0], updated_at: '2026-11-30T12:00:00Z', manuscript_file_url: `/api/admin/manuscripts/${manuscriptId}` };
    const legacy = await attachPublicationCover(article, journalStore.settings, await sourcePdf());
    const copy = new Uint8Array([37, 80, 68, 70]);
    vi.mocked(readDeliveryPdf).mockResolvedValueOnce(copy);

    expect(await prepareCurrentPublicationPdf(article, journalStore.settings, legacy)).toBe(copy);
    expect(readManuscript).not.toHaveBeenCalled();
  });

  it('rebuilds a legacy PDF publication from its original PDF without the duplicate cover', async () => {
    const article = {
      ...journalStore.articles[0],
      manuscript_file_url: '/api/admin/manuscripts/01234567-89ab-4cde-8fab-0123456789ab',
    };
    const source = await PDFDocument.create();
    source.addPage().drawText('Original article metadata and research');
    const sourceBytes = await source.save();
    const oldPublication = await attachPublicationCover(article, journalStore.settings, sourceBytes);
    expect((await PDFDocument.load(oldPublication)).getPageCount()).toBe(2);
    vi.mocked(readManuscript).mockResolvedValue({
      metadata: {
        id: '01234567-89ab-4cde-8fab-0123456789ab',
        name: 'original.pdf', extension: 'pdf', contentType: 'application/pdf', size: sourceBytes.length,
      },
      bytes: sourceBytes,
    });

    const current = await prepareCurrentPublicationPdf(article, journalStore.settings, oldPublication);
    const result = await PDFDocument.load(current);
    expect(result.getPageCount()).toBe(1);
    expect(result.getKeywords()).toContain('AGM_COVER_PAGES:0');
  });
});
