import type { JournalSettings, Language } from '@/types/journal';

/** The postal address in the page language, falling back to the main (Uzbek) address. */
export function journalAddress(settings: Pick<JournalSettings, 'address' | 'address_en' | 'address_ru'>, lang: Language) {
  const localized = lang === 'en' ? settings.address_en : lang === 'ru' ? settings.address_ru : undefined;
  return (localized?.trim() || settings.address?.trim() || '');
}
