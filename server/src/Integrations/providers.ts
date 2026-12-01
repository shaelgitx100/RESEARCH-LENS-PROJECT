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
