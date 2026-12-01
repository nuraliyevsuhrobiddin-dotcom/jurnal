import type { JournalSettings } from '@/types/journal';

/**
 * Selective databases the journal may be listed in. A database is shown on the
 * site only after the editors save the journal's own record URL on that
 * database's domain, so every displayed mark links to checkable evidence
 * (see the indexing policy). Marks of databases without a record are never shown.
 */
export interface IndexingDatabase {
  id: string;
  name: string;
  hosts: string[];
  example: string;
  logo?: { src: string; width: number; height: number };
}

export const indexingDatabases: IndexingDatabase[] = [
  { id: 'doaj', name: 'DOAJ', hosts: ['doaj.org'], example: 'https://doaj.org/toc/XXXX-XXXX', logo: { src: '/brands/doaj.svg', width: 1628, height: 527 } },
  { id: 'scopus', name: 'Scopus', hosts: ['scopus.com'], example: 'https://www.scopus.com/sourceid/…' },
  { id: 'web-of-science', name: 'Web of Science', hosts: ['mjl.clarivate.com'], example: 'https://mjl.clarivate.com/…' },
  { id: 'erih-plus', name: 'ERIH PLUS', hosts: ['kanalregister.hkdir.no'], example: 'https://kanalregister.hkdir.no/…' },
  { id: 'openalex', name: 'OpenAlex', hosts: ['openalex.org'], example: 'https://openalex.org/S…' },
  { id: 'base', name: 'BASE', hosts: ['base-search.net'], example: 'https://www.base-search.net/…' },
  { id: 'scilit', name: 'Scilit', hosts: ['scilit.com'], example: 'https://www.scilit.com/sources/…' },
  { id: 'road', name: 'ROAD', hosts: ['portal.issn.org'], example: 'https://portal.issn.org/resource/ISSN/XXXX-XXXX' },
  { id: 'cyberleninka', name: 'CyberLeninka', hosts: ['cyberleninka.ru'], example: 'https://cyberleninka.ru/journal/n/…' },
  { id: 'elibrary', name: 'eLIBRARY.RU', hosts: ['elibrary.ru'], example: 'https://elibrary.ru/title_about.asp?id=…' },
  { id: 'index-copernicus', name: 'Index Copernicus', hosts: ['journals.indexcopernicus.com'], example: 'https://journals.indexcopernicus.com/search/details?id=…' },
];

export interface IndexingRecord { id: string; url: string }
export interface ConfirmedIndexing { database: IndexingDatabase; url: string }

/** Why a record URL cannot stand as evidence, or null when it can. */
export function indexingRecordError(id: string, url: string): string | null {
  const database = indexingDatabases.find(item => item.id === id);
  if (!database) return 'Noma’lum indekslash bazasi.';
  let parsed: URL;
  try { parsed = new URL(url); } catch { return `${database.name}: to‘liq havola kiriting (${database.example}).`; }
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol !== 'https:' || !database.hosts.some(allowed => host === allowed || host.endsWith(`.${allowed}`))) {
    return `${database.name}: havola ${database.hosts[0]} saytidagi jurnal yozuviga olib borishi kerak.`;
  }
  if (parsed.pathname.replace(/\/+$/, '') === '' && !parsed.search) return `${database.name}: bosh sahifa emas, jurnalning o‘z yozuvi havolasini kiriting.`;
  return null;
}

/** Valid records in registry order; anything else in stored settings is ignored. */
export function confirmedIndexing(settings?: Pick<JournalSettings, 'indexing'>): ConfirmedIndexing[] {
  const records = settings?.indexing || [];
  return indexingDatabases.flatMap(database => {
    const record = records.find(item => item.id === database.id);
    return record && !indexingRecordError(record.id, record.url) ? [{ database, url: record.url }] : [];
  });
}
