import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { confirmedIndexing, indexingRecordError } from '@/lib/indexing';
import { POST } from '@/app/api/admin/settings/route';
import { journalStore } from '@/lib/data-store';
import { updateJournalSettings } from '@/lib/db';

vi.mock('@/lib/admin-access', () => ({ adminAccess: async () => null }));
vi.mock('@/lib/db', () => ({ getJournalSettings: vi.fn(), updateJournalSettings: vi.fn(async (value: object) => value) }));

beforeEach(() => vi.clearAllMocks());

describe('Indexing records', () => {
  it('accepts only the journal’s record on the database’s own domain', () => {
    expect(indexingRecordError('doaj', 'https://doaj.org/toc/2049-3630')).toBeNull();
    expect(indexingRecordError('scopus', 'https://www.scopus.com/sourceid/21101042209')).toBeNull();
    expect(indexingRecordError('doaj', 'https://doaj.org/')).toMatch(/bosh sahifa/);
    expect(indexingRecordError('doaj', 'http://doaj.org/toc/2049-3630')).toMatch(/doaj\.org/);
    expect(indexingRecordError('doaj', 'https://doaj.org.example.com/toc/2049-3630')).toMatch(/doaj\.org/);
    expect(indexingRecordError('doaj', 'https://fakedoaj.org/toc/2049-3630')).toMatch(/doaj\.org/);
    expect(indexingRecordError('doaj', 'doaj.org/toc/2049-3630')).toMatch(/to‘liq havola/);
    expect(indexingRecordError('unknown', 'https://example.org/a')).toMatch(/Noma’lum/);
  });

  it('shows confirmed databases only, in registry order', () => {
    const indexing = [
      { id: 'openalex', url: 'https://openalex.org/S4210000000' },
      { id: 'doaj', url: 'https://doaj.org/toc/2049-3630' },
      { id: 'scopus', url: 'https://example.org/scopus-badge' },
      { id: 'unknown', url: 'https://example.org/x' },
    ];
    expect(confirmedIndexing({ indexing }).map(item => item.database.id)).toEqual(['doaj', 'openalex']);
    expect(confirmedIndexing({})).toEqual([]);
  });

  it('refuses to save a record that would display a mark without evidence', async () => {
    const save = (indexing: object) => POST(new NextRequest('http://localhost/api/admin/settings', {
      method: 'POST', body: JSON.stringify({ ...journalStore.settings, indexing }),
    }));
    const rejected = await save([{ id: 'doaj', url: 'https://agmjoural.uz/doaj' }]);
    expect(rejected.status).toBe(400);
    expect((await rejected.json()).error).toMatch(/doaj\.org/);
    expect((await save([{ id: 'doaj', url: 'https://doaj.org/toc/1' }, { id: 'doaj', url: 'https://doaj.org/toc/2' }])).status).toBe(400);
    expect(updateJournalSettings).not.toHaveBeenCalled();

    expect((await save([{ id: 'doaj', url: ' https://doaj.org/toc/2049-3630 ' }])).status).toBe(200);
    expect(updateJournalSettings).toHaveBeenCalledWith(expect.objectContaining({ indexing: [{ id: 'doaj', url: 'https://doaj.org/toc/2049-3630' }] }));
  });
});
