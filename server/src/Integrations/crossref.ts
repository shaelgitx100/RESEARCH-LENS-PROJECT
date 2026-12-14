import { getJson } from './http.js';
import type { PaperRecord, SearchParams, SearchResult } from './types.js';
type Work = { DOI?: string; title?: string[]; author?: Array<{ given?: string; family?: string }>; abstract?: string; published?: { 'date-parts'?: number[][] }; 'published-online'?: { 'date-parts'?: number[][] }; 'published-print'?: { 'date-parts'?: number[][] }; 'container-title'?: string[]; URL?: string; type?: string; link?: Array<{ URL?: string; 'content-type'?: string }>; reference?: Array<{ DOI?: string }>; 'is-referenced-by-count'?: number };
function crossrefPublicationDate(work: Work): string | undefined {
  const parts = work['published-online']?.['date-parts']?.[0]
    || work.published?.['date-parts']?.[0]
    || work['published-print']?.['date-parts']?.[0];
  if (!parts?.length) return undefined;
  const [year, month, day] = parts;
  if (!year) return undefined;
  const yearText = String(year).padStart(4, '0');
  if (!month) return yearText;
  const monthText = String(month).padStart(2, '0');
  return day ? `${yearText}-${monthText}-${String(day).padStart(2, '0')}` : `${yearText}-${monthText}`;
}
const toRecord = (w: Work): PaperRecord => {
  const citationCount = w['is-referenced-by-count'] ?? null;
  const isPeerReviewed = /journal-article|proceedings-article/i.test(w.type || '');
  const impactTier: PaperRecord['impactTier'] =
    citationCount !== null && citationCount >= 100
      ? 'landmark'
      : citationCount !== null && citationCount >= 25
        ? 'high_impact'
        : isPeerReviewed
          ? 'peer_reviewed'
          : 'preprint';
  return {
    title: w.title?.[0] || 'Untitled',
    authors: (w.author || []).map((a) => [a.given, a.family].filter(Boolean).join(' ')),
    abstract: (w.abstract || '').replace(/<[^>]*>/g, ''),
    publicationYear: w.published?.['date-parts']?.[0]?.[0] || w['published-online']?.['date-parts']?.[0]?.[0] || w['published-print']?.['date-parts']?.[0]?.[0],
    publicationDate: crossrefPublicationDate(w),
    venue: w['container-title']?.[0] || '',
    paperType: /proceedings|conference/i.test(w.type || '') ? 'conference' : 'journal',
    isPeerReviewed,
    impactTier,
    DOI: w.DOI,
    source: 'crossref',
    externalId: w.DOI || w.URL || '',
    keywords: [],
    publicationUrl: w.URL || (w.DOI ? `https://doi.org/${w.DOI}` : ''),
    pdfUrl: w.link?.find((l) => /pdf/i.test(l['content-type'] || '') || /\.pdf(?:$|\?)/i.test(l.URL || ''))?.URL,
    openAccess: Boolean(w.link?.some((l) => /pdf/i.test(l['content-type'] || '') || /\.pdf(?:$|\?)/i.test(l.URL || ''))),
    citationCount,
    referenceCount: w.reference?.length ?? null,
    referencedWorks: (w.reference || []).map((r) => r.DOI || '').filter(Boolean),
  };
};
export async function searchRecentCrossref(
  fromDate: string,
  toDate: string,
  perPage: number,
  page = 1,
  sortMode: 'recent' | 'top' = 'recent',
) {
  const url = new URL('https://api.crossref.org/works');
  url.searchParams.set('filter', `from-pub-date:${fromDate},until-pub-date:${toDate}`);
  url.searchParams.set('sort', sortMode === 'top' ? 'is-referenced-by-count' : 'published');
  url.searchParams.set('order', 'desc');
  url.searchParams.set('rows', String(perPage));
  url.searchParams.set('offset', String(Math.max(0, (page - 1) * perPage)));
  const data = await getJson<{ message?: { items?: Work[]; 'total-results'?: number } }>(url.toString());
  return {
    results: (data.message?.items || []).map(toRecord),
    total: data.message?.['total-results'] || 0,
    provider: 'Crossref',
  };
}

export async function searchCrossref(p: SearchParams): Promise<SearchResult> {
  const doi = p.q.trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
  if (/^10\.\d{4,9}\/\S+$/i.test(doi)) {
    const exact = await getJson<{ message?: Work }>(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
    return { results: exact.message ? [toRecord(exact.message)] : [], total: exact.message ? 1 : 0, page: p.page, notes: ['Crossref DOI lookup returned the publisher-deposited record. Compare title, authors, venue and year to verify the citation.'] };
  }
  const url = new URL('https://api.crossref.org/works'); url.searchParams.set('query', [p.q, p.keywords, p.author && `author:${p.author}`, p.venue].filter(Boolean).join(' ')); url.searchParams.set('rows', String(p.perPage)); url.searchParams.set('offset', String((p.page - 1) * p.perPage));
  const filters: string[] = [];
  if (p.yearFrom || p.yearTo) filters.push(`from-pub-date:${p.yearFrom || 1500},until-pub-date:${p.yearTo || 2200}`);
  if (p.topPublished) filters.push('type:journal-article');
  if (filters.length) url.searchParams.set('filter', filters.join(','));
  if (p.sortBy === 'citations') {
    url.searchParams.set('sort', 'is-referenced-by-count');
    url.searchParams.set('order', 'desc');
  } else if (p.sortBy === 'recent') {
    url.searchParams.set('sort', 'published');
    url.searchParams.set('order', 'desc');
  }
  const data = await getJson<{ message?: { items?: Work[]; 'total-results'?: number } }>(url.toString());
  const results: PaperRecord[] = (data.message?.items || []).map(toRecord);
  return { results, total: data.message?.['total-results'] || 0, page: p.page, notes: ['Crossref is used for DOI and publication metadata verification. Abstracts and reference lists are available only when deposited by the publisher.'] };
}
