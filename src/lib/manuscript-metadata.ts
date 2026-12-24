import { manuscriptFieldNames } from './manuscript-fields';

/** Extract reviewable metadata suggestions from Uzbek, English and Russian manuscripts. */
export function extractManuscriptMetadata(text: string) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const abstractHeading = /^(?:\d+[.)]?\s+)?(?:abstract|summary|annotatsiya|аннотация)(?:\s*[:.\-–—]\s*|\s*$)/i;
  const keywordsHeading = /^(?:key\s*words|index terms|kalit so['’‘`]?zlar|ключевые слова)(?:\s*[:.\-–—]\s*|\s*$)/i;
  const bodyHeading = /^(?:\d+(?:\.\d+)*[.)]?\s+)?(?:introduction|background|materials? and methods|methods|methodology|results|discussion|conclusions?|references|bibliography|kirish|metodlar|natijalar|muhokama|xulosa|adabiyotlar|введение|методы|результаты|обсуждение|заключение|литература)(?:\s*$|\s*[:.\-–—])/i;
  const abstractAt = lines.findIndex(line => abstractHeading.test(line));
  const keywordsAt = lines.findIndex(line => keywordsHeading.test(line));
  const bodyAt = lines.findIndex(line => bodyHeading.test(line));
  const frontEnd = Math.min(...[abstractAt, bodyAt, 40].filter(index => index >= 0));
  const front = lines.slice(0, frontEnd);
  const labeled = (pattern: RegExp) => {
    const at = front.findIndex(line => pattern.test(line));
    if (at < 0) return undefined;
    const inline = front[at].replace(pattern, '').trim();
    const value = inline || front[at + 1];
    return value && !/^(?:title|author|corresponding author|affiliation|country|e-?mail|sarlavha|muallif|mas['’‘`]?ul muallif|tashkilot|mamlakat|название|автор|организация|страна)\s*:/i.test(value) ? value : undefined;
  };
  const titlePattern = /^(?:(?:article\s+)?title|sarlavha|maqola nomi|название(?: статьи)?)\s*:\s*/i;
  const title = labeled(titlePattern) || front.find(line => line.length >= 5 && !/^\{\{/.test(line) && !/^\d[\d.\-:/ ]*$/.test(line) && !/^(?:udc|author|corresponding author|affiliation|country|e-?mail|doi|orcid|muallif|mas['’‘`]?ul muallif|tashkilot|mamlakat|email)\b/i.test(line));

  const abstract: string[] = [];
  if (abstractAt >= 0) {
    const inline = lines[abstractAt].replace(abstractHeading, '');
    if (inline) abstract.push(inline);
    for (let at = abstractAt + 1; at < lines.length; at++) {
      const line = lines[at];
      const structured = keywordsAt > at && !/^(?:\d+[.)]?\s+)?(?:introduction|kirish|введение)(?:\s|:|$)/i.test(line);
      if (keywordsHeading.test(line) || (bodyHeading.test(line) && !structured)) break;
      abstract.push(line);
    }
  }
  const keywordLines: string[] = [];
  if (keywordsAt >= 0) {
    const inline = lines[keywordsAt].replace(keywordsHeading, '');
    if (inline) keywordLines.push(inline);
    for (const line of lines.slice(keywordsAt + 1, keywordsAt + 5)) {
      if (bodyHeading.test(line) || abstractHeading.test(line) || (!/[,;]/.test(line) && keywordLines.length)) break;
      keywordLines.push(line);
    }
  }
  const referencesAt = lines.findIndex(line => /^(?:\d+[.)]?\s+)?(?:references|bibliography|adabiyotlar|foydalanilgan adabiyotlar|литература|список литературы)\s*[:.]?$/i.test(line));
  const cleanAuthorName = (value: string) => value.replace(/(?:[¹²³⁴⁵⁶⁷⁸⁹⁰*]|\d{1,2})+$/g, '').replace(/^\d+[.)]\s*/, '').trim();
  const isAuthorName = (value: string) => /^[\p{L}][\p{L}\p{M}'’‘`.-]+(?:\s+[\p{L}\p{M}'’‘`.-]+){1,4}$/u.test(cleanAuthorName(value));
  const authorLabel = /^(?:corresponding\s+author|author(?:\s+(?:name|\d+))?|muallif|mas['’‘`]?ul muallif|автор|контактный автор)\s*:\s*/i;
  const labeledTitleIndex = front.findIndex(line => titlePattern.test(line));
  const titleIndex = title ? labeledTitleIndex >= 0 ? labeledTitleIndex : front.indexOf(title) : -1;
  const byline = titleIndex >= 0 ? front[titleIndex + 1] : undefined;
  const authorName = labeled(authorLabel)
    || (byline?.includes(',') && isAuthorName(byline.split(',')[0]) ? cleanAuthorName(byline.split(',')[0]) : undefined)
    || front.find(line => line !== title && !line.includes(':') && isAuthorName(line) && !/\b(?:university|institute|college|department|universitet|institut|kafedra)\b/i.test(line));
  const parseAuthorEntry = (value: string, isCorresponding = false) => {
    const parts = value.split('|').map(part => part.trim());
    const full_name = cleanAuthorName((parts[0] || '').replace(/\s*\(corresponding\)$/i, '')).slice(0, 150);
    if (!full_name || /^\{\{|^(?:author|coauthor|coauthors?)$/i.test(full_name)) return undefined;
    const email = parts.map(part => part.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]).find(Boolean) || '';
    const orcid = parts.map(part => part.match(/(?:https?:\/\/orcid\.org\/)?\d{4}-\d{4}-\d{4}-\d{3}[\dX]/i)?.[0]).find(Boolean)?.replace(/^https?:\/\/orcid\.org\//i, '') || '';
    const remainder = parts.slice(1).filter(part => !part.includes('@') && !/\d{4}-\d{4}-\d{4}-\d{3}[\dX]/i.test(part));
    const country = remainder.find(part => /^(?:uz|usa|uk|russia|o['’‘]?zbekiston|united states|united kingdom)$/i.test(part)) || '';
    const affiliation = remainder.find(part => part !== country) || '';
    return { full_name, email, affiliation, country, orcid, is_corresponding: isCorresponding };
  };
  const explicitEmail = labeled(/^e-?mail\s*:\s*/i);
  const primary = parseAuthorEntry(authorName || '', true);
  if (primary) {
    primary.email = primary.email || (explicitEmail || front.join(' ')).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '';
    primary.affiliation = primary.affiliation || labeled(/^(?:affiliation|tashkilot|organization|организация)\s*:\s*/i) || '';
    primary.country = primary.country || labeled(/^(?:country|mamlakat|страна)\s*:\s*/i) || '';
    const primaryOrcid = labeled(/^orcid(?:\s*\(.*?\))?\s*:\s*/i);
    primary.orcid = primary.orcid || primaryOrcid?.match(/(?:https?:\/\/orcid\.org\/)?\d{4}-\d{4}-\d{4}-\d{3}[\dX]/i)?.[0]?.replace(/^https?:\/\/orcid\.org\//i, '') || '';
  }
  const explicitCoauthors = front
    .filter(line => /^(?:coauthor|author\s+\d+|hammuallif|соавтор)\s*:/i.test(line))
    .map(line => parseAuthorEntry(line.replace(/^[^:]+:\s*/, '')))
    .filter((author): author is NonNullable<typeof author> => Boolean(author));
  const coauthorLine = front.find(line => /^(?:coauthors?(?:\s+and\s+affiliations)?|hammualliflar(?:\s+va\s+tashkilotlari)?|соавторы)\s*:/i.test(line));
  const coauthorValue = coauthorLine?.replace(/^[^:]+:\s*/, '').trim();
  const listedCoauthors = coauthorValue && !/^\{\{|^coauthors?$/i.test(coauthorValue)
    ? coauthorValue.split(/\s*;\s*/).map(value => parseAuthorEntry(value)).filter((author): author is NonNullable<typeof author> => Boolean(author))
    : [];
  const namesOnSeparateLines = front
    .filter(line => line !== title && line !== authorName && !line.includes(':') && isAuthorName(line) && !/\b(?:university|institute|college|department|universitet|institut|kafedra)\b/i.test(line))
    .map(line => parseAuthorEntry(cleanAuthorName(line)))
    .filter((author): author is NonNullable<typeof author> => Boolean(author));
  const namesOnByline = byline && byline.includes(',') && !byline.includes('@')
    ? byline.split(/\s*,\s*/).map(cleanAuthorName).filter(isAuthorName).map(value => parseAuthorEntry(value)).filter((author): author is NonNullable<typeof author> => Boolean(author))
    : [];
  const orcidByAuthor = new Map<number, string>();
  let nextOrcidIndex = 0;
  for (const line of front) {
    const match = line.match(/^orcid(?:\s+(\d+))?(?:\s*\(.*?\))?\s*:\s*(.*)$/i);
    if (!match) continue;
    const orcid = match[2].match(/(?:https?:\/\/orcid\.org\/)?\d{4}-\d{4}-\d{4}-\d{3}[\dX]/i)?.[0]?.replace(/^https?:\/\/orcid\.org\//i, '');
    if (!orcid) continue;
    const index = match[1] ? Number(match[1]) - 1 : nextOrcidIndex++;
    if (index >= 0 && index < 30) orcidByAuthor.set(index, orcid);
  }
  const authors = [primary, ...explicitCoauthors, ...listedCoauthors, ...namesOnSeparateLines, ...namesOnByline]
    .filter((author): author is NonNullable<typeof author> => Boolean(author))
    .filter((author, index, all) => all.findIndex(item => item.full_name.toLowerCase() === author.full_name.toLowerCase()) === index)
    .slice(0, 30)
    .map((author, index) => ({ ...author, orcid: author.orcid || orcidByAuthor.get(index) || '', is_corresponding: index === 0 }));

  return {
    title: title?.slice(0, 500),
    abstract: abstract.join('\n\n').slice(0, 10000) || undefined,
    keywords: keywordLines.join(', ').split(/[,;]/).map(word => word.trim()).filter(word => word.length > 1).join(', ').slice(0, 1000) || undefined,
    author_name: authorName?.slice(0, 150),
    email: (explicitEmail || front.join(' ')).match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]?.slice(0, 254),
    affiliation: labeled(/^(?:affiliation|tashkilot|organization|организация)\s*:\s*/i)?.slice(0, 500),
    country: labeled(/^(?:country|mamlakat|страна)\s*:\s*/i)?.slice(0, 100),
    coauthors: authors.slice(1).map(({ full_name, email, affiliation, country, orcid }) => ({ full_name, email, affiliation, country, orcid })),
    authors,
    references: referencesAt >= 0 ? lines.slice(referencesAt + 1) : undefined,
  };
}

export type ManuscriptMetadata = ReturnType<typeof extractManuscriptMetadata>;

export function metadataReport(metadata: ManuscriptMetadata) {
  return {
    found: manuscriptFieldNames.filter(field => Boolean(metadata[field])),
    missing: manuscriptFieldNames.filter(field => !metadata[field]),
  };
}
