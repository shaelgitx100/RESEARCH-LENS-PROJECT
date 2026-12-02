import { getJson } from './http.js';
import { paceProvider } from './rateLimit.js';
import { AppError } from '../Utils/AppError.js';
import type { PaperRecord, SearchParams, SearchResult } from './types.js';
type Paper = { paperId?: string; title?: string; abstract?: string; year?: number; authors?: Array<{ name: string }>; venue?: string; url?: string; externalIds?: { DOI?: string }; citationCount?: number; referenceCount?: number; isOpenAccess?: boolean; openAccessPdf?: { url?: string }; fieldsOfStudy?: string[]; publicationTypes?: string[] };
const paperFields = 'title,abstract,year,authors,venue,url,externalIds,citationCount,referenceCount,isOpenAccess,openAccessPdf,fieldsOfStudy,publicationTypes';
const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();

export async function searchSemanticScholar(p: SearchParams): Promise<SearchResult> {
  // Semantic Scholar paper search only matches title/abstract text; putting an
  // author or venue into `query` makes a valid topic query far too restrictive.
  const query = [p.q, p.keywords, !p.q && !p.keywords ? p.author : ''].filter((value): value is string => Boolean(value?.trim()))
    .join(' ').replace(/[‐‑‒–—-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!query) throw new AppError(400, 'Enter a topic or title to search Semantic Scholar.');

  const authorFilter = p.author?.trim();
  const candidateLimit = authorFilter ? 100 : p.perPage;
  const url = new URL('https://api.semanticscholar.org/graph/v1/paper/search');
  url.searchParams.set('query', query);
  url.searchParams.set('limit', String(candidateLimit));
  url.searchParams.set('offset', String(authorFilter ? 0 : (p.page - 1) * p.perPage));
  url.searchParams.set('fields', paperFields);
  if (p.yearFrom || p.yearTo) url.searchParams.set('year', `${p.yearFrom || ''}-${p.yearTo || ''}`);
  if (p.venue?.trim()) url.searchParams.set('venue', p.venue.trim());
  // S2's filter specifically means a public PDF is available.
  if (p.openAccess) url.searchParams.set('openAccessPdf', '');
  if (p.topPublished) url.searchParams.set('publicationTypes', 'JournalArticle,Conference,Review');
  const headers: Record<string, string> = {}; if (process.env.SEMANTIC_SCHOLAR_API_KEY) headers['x-api-key'] = process.env.SEMANTIC_SCHOLAR_API_KEY;
  await paceProvider('semanticscholar', 1100);
  let data: { data?: Paper[]; total?: number };
  try {
    data = await getJson<{ data?: Paper[]; total?: number }>(url.toString(), headers);
  } catch (error) {
    // Unauthenticated or rejected Semantic Scholar requests on cloud IPs often receive 403/504;
    // surface as 429 so providers.ts can transparently fall back to OpenAlex.
    if (error instanceof AppError && error.status === 502) {
      throw new AppError(429, 'Semantic Scholar quota or access limit reached.');
    }
    throw error;
  }
  const papers = (data.data || []).map((w): PaperRecord => {
    const citationCount = w.citationCount ?? null;
    const isPeerReviewed = Boolean(w.publicationTypes?.some((t) => /journalarticle|conference|review/i.test(t)));
    const impactTier: PaperRecord['impactTier'] =
      citationCount !== null && citationCount >= 100
        ? 'landmark'
        : citationCount !== null && citationCount >= 25
          ? 'high_impact'
          : isPeerReviewed
            ? 'peer_reviewed'
            : 'preprint';
    return {
      title: w.title || 'Untitled', authors: (w.authors || []).map((a) => a.name), abstract: w.abstract || '',
      publicationYear: w.year, venue: w.venue || '',
      paperType: w.publicationTypes?.some((type) => /conference/i.test(type)) ? 'conference' : 'journal',
      isPeerReviewed,
      impactTier,
      DOI: w.externalIds?.DOI, source: 'semanticscholar', externalId: w.paperId || '',
      keywords: w.fieldsOfStudy || [], publicationUrl: w.openAccessPdf?.url || w.url || '',
      pdfUrl: w.openAccessPdf?.url || undefined,
      openAccess: !!w.isOpenAccess, citationCount,
      referenceCount: w.referenceCount ?? null, referencedWorks: [],
    };
  });
  const matchingPapers = authorFilter
    ? papers.filter((paper) => paper.authors.some((name) => normalize(name).includes(normalize(authorFilter))))
    : papers;
  const sortedPapers = p.sortBy === 'citations'
    ? [...matchingPapers].sort((a, b) => (b.citationCount ?? 0) - (a.citationCount ?? 0))
    : p.sortBy === 'recent'
      ? [...matchingPapers].sort((a, b) => (b.publicationYear ?? 0) - (a.publicationYear ?? 0))
      : matchingPapers;
  const results = authorFilter
    ? sortedPapers.slice((p.page - 1) * p.perPage, p.page * p.perPage)
    : sortedPapers;
  const notes = [
    'Semantic Scholar matches the topic against titles and abstracts. Citation and reference lists are loaded separately when needed. Configure SEMANTIC_SCHOLAR_API_KEY for the authenticated rate limit.',
  ];
  if (authorFilter && (data.total || 0) > candidateLimit) notes.push('Author filtering is applied to the first 100 relevance-ranked matches returned by Semantic Scholar.');
  if (p.openAccess) notes.push('Open access filtering uses Semantic Scholar records with a publicly available PDF.');
  return { results, total: authorFilter ? matchingPapers.length : data.total || 0, page: p.page, notes };
}
export async function recommendSemanticScholar(paperId: string, limit = 10): Promise<SearchResult> {
  const url = new URL(`https://api.semanticscholar.org/recommendations/v1/papers/forpaper/${encodeURIComponent(paperId)}`); url.searchParams.set('limit', String(Math.min(20, Math.max(1, limit)))); url.searchParams.set('fields', paperFields);
  const headers: Record<string, string> = {}; if (process.env.SEMANTIC_SCHOLAR_API_KEY) headers['x-api-key'] = process.env.SEMANTIC_SCHOLAR_API_KEY;
  const data = await getJson<{ recommendedPapers?: Paper[] }>(url.toString(), headers);
  const results: PaperRecord[] = (data.recommendedPapers || []).map((w) => ({ title: w.title || 'Untitled', authors: (w.authors || []).map((a) => a.name), abstract: w.abstract || '', publicationYear: w.year, venue: w.venue || '', paperType: 'journal', DOI: w.externalIds?.DOI, source: 'semanticscholar', externalId: w.paperId || '', keywords: w.fieldsOfStudy || [], publicationUrl: w.openAccessPdf?.url || w.url || '', openAccess: !!w.isOpenAccess, citationCount: w.citationCount ?? null, referenceCount: w.referenceCount ?? null, referencedWorks: [] }));
  return { results, total: results.length, notes: ['Recommendations are generated by Semantic Scholar and are relevance suggestions, not evidence of a research gap.'] };
}
