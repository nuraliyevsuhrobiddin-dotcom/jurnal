import { describe, expect, it } from 'vitest';
import { journalAddress } from '@/lib/journal-address';
import { getPolicyDocument, getPolicyDocuments } from '@/lib/policies';
import type { JournalSettings } from '@/types/journal';

const settings: JournalSettings = {
  journal_name: 'AGM Journal', publisher: 'AGM Publishing', tagline: 'Research journal', established_year: 2026, contact_email: 'editorial@example.org',
  address: 'O‘zbekiston, Shahrisabz shahri, 10-uy', address_en: '10 Shahrisabz Street, Shahrisabz, Uzbekistan',
};
const text = (id: Parameters<typeof getPolicyDocument>[0], lang: 'uz' | 'en' | 'ru', value = settings) => JSON.stringify(getPolicyDocument(id, lang, value));

describe('Journal address and policy wording', () => {
  it('uses the address written for the page language and falls back to the main address', () => {
    expect(journalAddress(settings, 'en')).toBe('10 Shahrisabz Street, Shahrisabz, Uzbekistan');
    expect(journalAddress(settings, 'ru')).toBe('O‘zbekiston, Shahrisabz shahri, 10-uy');
    expect(journalAddress({ address: '  ' }, 'uz')).toBe('');
    expect(text('journal-charter', 'en')).toContain('10 Shahrisabz Street');
    expect(text('journal-charter', 'uz')).toContain('Shahrisabz shahri');
  });

  it('keeps guard wording out of the public policies', () => {
    for (const lang of ['uz', 'en', 'ru'] as const) {
      const all = JSON.stringify(getPolicyDocuments(lang, settings));
      expect(all).not.toMatch(/invented date|invented fee|inventing or inferring|invented fixed|o‘ylab topilgan|вымышлен/);
    }
  });

  it('describes confirmed indexing links and the privacy facts of the site', () => {
    expect(text('indexing', 'en')).toContain('link to the journal’s own record');
    expect(text('indexing', 'uz')).toContain('o‘z yozuviga havola');
    expect(text('indexing', 'ru')).toContain('ссылкой на запись журнала');
    for (const [lang, orcid, hash] of [['en', 'ORCID iD', 'one-way hash'], ['uz', 'ORCID iD', 'bir tomonlama xesh'], ['ru', 'ORCID iD', 'одностороннего хеша']] as const) {
      expect(text('privacy', lang)).toContain(orcid);
      expect(text('privacy', lang)).toContain(hash);
    }
  });
});
