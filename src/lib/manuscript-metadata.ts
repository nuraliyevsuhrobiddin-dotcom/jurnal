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
  const explicitEmail = labeled(/^e-?mail\s*:\s*/i);
  const authorName = labeled(/^(?:corresponding\s+author|author(?:\s+name)?|muallif|mas['’‘`]?ul muallif|автор|контактный автор)\s*:\s*/i) || front.find(line => line !== title && /^[\p{L}][\p{L}\p{M}'’‘`.-]+(?:\s+[\p{L}\p{M}'’‘`.-]+){1,4}$/u.test(line));
  const coauthorLine = front.find(line => /^(?:coauthors?(?:\s+and\s+affiliations)?|hammualliflar(?:\s+va\s+tashkilotlari)?|соавторы)\s*:/i.test(line));
  const coauthorValue = coauthorLine?.replace(/^[^:]+:\s*/, '').trim();
  const coauthors = coauthorValue && !/^\{\{|^coauthors?$/i.test(coauthorValue)
    ? coauthorValue.split(/\s*[;,]\s*/).map(full_name => ({ full_name: full_name.replace(/^\d+[.)]\s*/, '').trim().slice(0, 150), email: '', affiliation: '', country: '' })).filter(author => author.full_name.length > 1).slice(0, 30)
    : [];
  return {
    title: title?.slice(0, 500),
    abstract: abstract.join('\n\n').slice(0, 10000) || undefined,
    keywords: keywordLines.join(', ').split(/[,;]/).map(word => word.trim()).filter(word => word.length > 1).join(', ').slice(0, 1000) || undefined,
    author_name: authorName?.slice(0, 150),
    email: (explicitEmail || front.join(' ')).match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]?.slice(0, 254),
    affiliation: labeled(/^(?:affiliation|tashkilot|организация)\s*:\s*/i)?.slice(0, 500),
    country: labeled(/^(?:country|mamlakat|страна)\s*:\s*/i)?.slice(0, 100),
    coauthors,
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
