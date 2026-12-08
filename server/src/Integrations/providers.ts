import { searchCrossref } from './crossref.js';
import { searchOpenAlex } from './openAlex.js';
import { searchSemanticScholar } from './semanticScholar.js';
import { SearchParams, SearchResult } from './types.js';
import { searchArxiv } from './arxiv.js';
import { searchCore } from './core.js';
import { searchPubMed } from './pubmed.js';
import { searchDoaj } from './doaj.js';
import { AppError } from '../Utils/AppError.js';

export type Provider = 'openalex' | 'crossref' | 'semanticscholar' | 'arxiv' | 'core' | 'pubmed' | 'doaj';
export type SearchProvider = Provider | 'all';

const allSearchProviders: Provider[] = ['openalex', 'semanticscholar', 'crossref', 'arxiv', 'pubmed', 'doaj', 'core'];
const providerLabels: Record<Provider, string> = {
  openalex: 'OpenAlex', crossref: 'Crossref', semanticscholar: 'Semantic Scholar',
  arxiv: 'arXiv', core: 'CORE', pubmed: 'PubMed', doaj: 'DOAJ',
};

export async function searchAllProviders(params: SearchParams): Promise<SearchResult> {
  const responses = await Promise.allSettled(allSearchProviders.map((provider) => searchProvider(provider, params)));
  const successful = responses.flatMap((response, index) => response.status === 'fulfilled'
    ? [{ provider: allSearchProviders[index], result: response.value }]
    : []);
  if (!successful.length) {
    const failures = responses.map((response, index) => `${providerLabels[allSearchProviders[index]]}: ${response.status === 'rejected' && response.reason instanceof Error ? response.reason.message : 'unavailable'}`);
    throw new AppError(502, `All research platforms failed to return results. ${failures.join(' · ')}`);
  }

  // Round-robin keeps the combined list balanced instead of filling it with
  // the first provider's entire page. DOI/title matching removes cross-index duplicates.
  const results: SearchResult['results'] = [];
  const seen = new Set<string>();
  const maxPageLength = Math.max(...successful.map(({ result }) => result.results.length));
  for (let index = 0; index < maxPageLength; index += 1) {
    for (const { result } of successful) {
      const paper = result.results[index];
      if (!paper) continue;
      const doi = paper.DOI?.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').trim().toLowerCase();
      const title = paper.title.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      const key = doi ? `doi:${doi}` : `title:${title}`;
      if (!title || seen.has(key)) continue;
      seen.add(key);
      results.push(paper);
    }
  }

  if (params.sortBy === 'citations') results.sort((a, b) => (b.citationCount ?? 0) - (a.citationCount ?? 0));
  else if (params.sortBy === 'recent') results.sort((a, b) => (b.publicationYear ?? 0) - (a.publicationYear ?? 0));

  const notes = [`Federated search queried ${successful.length} of ${allSearchProviders.length} API-enabled scholarly indexes. Duplicate DOI/title records were merged; source counts may overlap.`];
  for (const { provider, result } of successful) {
    if (result.notes?.length) notes.push(`${providerLabels[provider]}: ${result.notes.join(' ')}`);
  }
  responses.forEach((response, index) => {
    if (response.status === 'rejected') {
      const detail = response.reason instanceof Error ? response.reason.message : 'provider unavailable';
      notes.push(`${providerLabels[allSearchProviders[index]]} did not respond: ${detail}`);
    }
  });
  return {
    results,
    total: successful.reduce((sum, { result }) => sum + result.total, 0),
    page: params.page,
    provider: 'all',
    notes,
  };
}

export async function searchProvider(provider: Provider, params: SearchParams): Promise<SearchResult> {
  if (provider === 'crossref') return searchCrossref(params);
  if (provider === 'semanticscholar') {
    try {
      return await searchSemanticScholar(params);
    } catch (error) {
      if (!(error instanceof AppError) || error.status !== 429) throw error;
      const fallback = await searchOpenAlex(params);
      return {
        ...fallback,
        provider: 'openalex',
        notes: ['Semantic Scholar rate limited this search; results below are from OpenAlex instead.', ...fallback.notes],
      };
    }
  }
  if (provider === 'arxiv') return searchArxiv(params);
  if (provider === 'core') return searchCore(params);
  if (provider === 'pubmed') return searchPubMed(params);
  if (provider === 'doaj') return searchDoaj(params);
  try {
    return await searchOpenAlex(params);
  } catch (error) {
    if (!(error instanceof AppError) || ![429, 502].includes(error.status)) throw error;
    const fallback = await searchCrossref(params);
    return {
      ...fallback,
      provider: 'crossref',
      notes: ['OpenAlex is currently rate limiting requests; results below are from Crossref instead.', ...fallback.notes],
    };
  }
}
