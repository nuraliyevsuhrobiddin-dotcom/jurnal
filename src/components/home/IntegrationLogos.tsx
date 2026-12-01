import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { Language } from '@/types/journal';
import type { ConfirmedIndexing } from '@/lib/indexing';

const copy = {
  uz: {
    eyebrow: 'Ilmiy infratuzilma',
    title: 'Ilmiy qidiruv va identifikatorlar',
    details: 'Batafsil',
    descriptions: ['Ilmiy metama’lumotlar', 'DOI havolalari', 'Tadqiqotlar repozitoriysi', 'Tadqiqotchi profillari', 'Ochiq kirish', 'Litsenziya: CC BY 4.0'],
    indexed: 'Indekslangan bazalar',
    record: 'jurnal yozuvini ochish',
  },
  en: {
    eyebrow: 'Research infrastructure',
    title: 'Discovery & identifiers',
    details: 'Explore services',
    descriptions: ['Scholarly metadata', 'DOI links', 'Research repository', 'Researcher profiles', 'Free to read', 'Licence: CC BY 4.0'],
    indexed: 'Indexed in',
    record: 'open the journal record',
  },
  ru: {
    eyebrow: 'Научная инфраструктура',
    title: 'Поиск и идентификаторы',
    details: 'Подробнее',
    descriptions: ['Научные метаданные', 'Ссылки DOI', 'Репозиторий исследований', 'Профили исследователей', 'Открытый доступ', 'Лицензия: CC BY 4.0'],
    indexed: 'Индексируется в',
    record: 'открыть запись журнала',
  },
};

// The last two describe the journal's own access policy and licence, so they link to them.
const providers = [
  { id: 'google-scholar', name: 'Google Scholar', logo: '/brands/google-scholar.svg', width: 190, height: 44 },
  { id: 'crossref', name: 'Crossref', logo: '/brands/crossref.svg', width: 200, height: 68 },
  { id: 'zenodo', name: 'Zenodo', logo: '/brands/zenodo.png', width: 200, height: 80 },
  { id: 'orcid', name: 'ORCID', logo: '/brands/orcid.png', width: 128, height: 128 },
  { id: 'open-access', name: 'Open Access', logo: '/brands/open-access.svg', width: 64, height: 100, href: (lang: Language) => `/${lang}/open-access` },
  { id: 'cc-by', name: 'Creative Commons Attribution 4.0', logo: '/brands/cc-by.svg', width: 88, height: 31, href: (lang: Language) => `/${lang}/open-access` },
];

export function IntegrationLogos({ lang, indexing = [] }: { lang: Language; indexing?: ConfirmedIndexing[] }) {
  const text = copy[lang];
  return (
    <section className="catalog-integrations" aria-labelledby="integrations-title">
      <div className="journal-container">
        <div className="catalog-integrations-heading">
          <div>
            <p className="catalog-eyebrow">{text.eyebrow}</p>
            <h2 id="integrations-title">{text.title}</h2>
          </div>
          <Link className="catalog-text-link" href={`/${lang}/integrations`}>
            {text.details}<ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="catalog-integrations-grid">
          {providers.map((provider, index) => (
            <Link
              key={provider.id}
              className={`catalog-integration-card catalog-integration-${provider.id}`}
              href={provider.href ? provider.href(lang) : `/${lang}/integrations#${provider.id}`}
              aria-label={`${provider.name}: ${text.descriptions[index]}`}
            >
              <span className="catalog-integration-logo">
                <Image
                  src={provider.logo}
                  alt={provider.id === 'orcid' || provider.id === 'open-access' ? '' : provider.name}
                  width={provider.width}
                  height={provider.height}
                  unoptimized
                />
                {provider.id === 'orcid' && <span className="catalog-integration-orcid-text">ORCID</span>}
                {provider.id === 'open-access' && <span className="catalog-integration-oa-text">Open Access</span>}
              </span>
              <span className="catalog-integration-meta"><span>{text.descriptions[index]}</span></span>
            </Link>
          ))}
        </div>
        {indexing.length > 0 && (
          <div className="catalog-indexed" aria-labelledby="indexed-in-title">
            <h3 id="indexed-in-title">{text.indexed}</h3>
            <ul>
              {indexing.map(({ database, url }) => (
                <li key={database.id}>
                  <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`${database.name}: ${text.record}`}>
                    {database.logo
                      ? <Image src={database.logo.src} alt={database.name} width={database.logo.width} height={database.logo.height} unoptimized />
                      : <span className="catalog-indexed-name">{database.name}</span>}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
