import { getJson } from './http.js';
import type { PaperRecord, SearchParams, SearchResult } from './types.js';
import { paceProvider } from './rateLimit.js';
import { AppError } from '../Utils/AppError.js';

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const tag = (s: string, name: string) => decode(s.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i'))?.[1]?.replace(/<[^>]+>/g, ' ') || '');

function reconstructAbstract(index?: Record<string, number[]>): string {
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index || {})) {
    for (const p of positions) words[p] = word;
  }
  return words.join(' ');
}

async function searchArxivViaOpenAlex(p: SearchParams): Promise<SearchResult> {
  const url = new URL('https://api.openalex.org/works');
  const filters = ['primary_location.source.id:S4306400194'];
  if (p.yearFrom && p.yearTo) filters.push(`publication_year:${p.yearFrom}-${p.yearTo}`);
  else if (p.yearFrom) filters.push(`from_publication_date:${p.yearFrom}-01-01`);
  else if (p.yearTo) filters.push(`to_publication_date:${p.yearTo}-12-31`);

  url.searchParams.set('filter', filters.join(','));
  const query = [p.q, p.keywords, p.author].filter(Boolean).join(' ').trim();
  if (query) url.searchParams.set('search', query);
  url.searchParams.set('page', String(p.page));
  url.searchParams.set('per-page', String(p.perPage));

  const data = await getJson<{
    results?: Array<{
      id: string;
      doi?: string;
      title?: string;
      publication_year?: number;
      publication_date?: string;
      authorships?: Array<{ author?: { display_name?: string } }>;
      abstract_inverted_index?: Record<string, number[]>;
      primary_location?: { landing_page_url?: string; pdf_url?: string };
      open_access?: { oa_url?: string };
      cited_by_count?: number;
      concepts?: Array<{ display_name?: string }>;
    }>;
    meta?: { count?: number };
  }>(url.toString());

  const results: PaperRecord[] = (data.results || []).map((w) => {
    const landing = w.primary_location?.landing_page_url || w.doi || w.id;
    const pdfUrl = w.primary_location?.pdf_url
      || w.open_access?.oa_url
      || (landing.includes('arxiv.org/abs/') ? `${landing.replace('/abs/', '/pdf/').replace(/\.pdf$/i, '')}.pdf` : undefined);
    return {
      title: w.title || 'Untitled',
      authors: (w.authorships || []).map((a) => a.author?.display_name || '').filter(Boolean),
      abstract: reconstructAbstract(w.abstract_inverted_index),
      publicationYear: w.publication_year,
      publicationDate: w.publication_date,
      venue: 'arXiv',
      paperType: 'preprint',
      DOI: w.doi?.replace(/^https?:\/\/doi\.org\//, ''),
      source: 'arxiv',
      externalId: landing || w.id,
      keywords: (w.concepts || []).map((c) => c.display_name || '').filter(Boolean).slice(0, 12),
      publicationUrl: landing,
      pdfUrl,
      openAccess: true,
      citationCount: w.cited_by_count ?? null,
      referencedWorks: [],
      isPreprint: true,
    };
  });

  return {
    results,
    total: data.meta?.count ?? results.length,
    page: p.page,
    notes: [
      'arXiv direct API blocked this server IP (403); showing verified arXiv preprints retrieved via OpenAlex.',
      'arXiv records are preprints. Publication elsewhere is not independently verified; check Crossref or another publication registry.',
    ],
  };
}

export async function searchArxiv(p: SearchParams): Promise<SearchResult> {
  const url = new URL('https://export.arxiv.org/api/query');
  url.searchParams.set('search_query', `all:${(p.q || p.keywords || '').replace(/[{}]/g, ' ')}`);
  url.searchParams.set('start', String((p.page - 1) * p.perPage));
  url.searchParams.set('max_results', String(p.perPage));
  url.searchParams.set('sortBy', 'relevance');

  try {
    const xml = await getJsonText(url.toString());
    const blocks = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
    const results: PaperRecord[] = blocks.map((entry) => {
      const id = tag(entry, 'id');
      const authors = [...entry.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/g)].map((m) => decode(m[1]));
      const category = [...entry.matchAll(/<category[^>]*term="([^"]+)"/g)].map((m) => m[1]);
      const pdfUrl = id ? `${id.replace('/abs/', '/pdf/').replace(/\.pdf$/i, '')}.pdf` : undefined;
      return {
        title: tag(entry, 'title').replace(/\s+/g, ' '),
        authors,
        abstract: tag(entry, 'summary').replace(/\s+/g, ' '),
        publicationYear: Number(tag(entry, 'published').slice(0, 4)) || undefined,
        venue: category.join(', '),
        paperType: 'preprint',
        source: 'arxiv',
        externalId: id,
        keywords: category,
        publicationUrl: id,
        pdfUrl,
        openAccess: true,
        citationCount: null,
        referencedWorks: [],
        isPreprint: true,
      };
    });
    const count = Number(xml.match(/<opensearch:totalResults[^>]*>(\d+)</)?.[1] || results.length);
    return {
      results,
      total: count,
      page: p.page,
      notes: ['arXiv records are preprints. Publication elsewhere is not independently verified; check Crossref or another publication registry.'],
    };
  } catch (error) {
    if (error instanceof AppError && (error.status === 403 || error.status === 429 || error.status === 502)) {
      return searchArxivViaOpenAlex(p);
    }
    throw error;
  }
}

async function getJsonText(url: string): Promise<string> {
  await paceProvider('arxiv', 3000);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  const contact = (process.env.EMAIL_FROM || process.env.ADMIN_EMAIL || 'support@researchlens.app').trim();
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/atom+xml, application/xml, text/xml',
        'User-Agent': `ResearchLens/1.0 (Academic Research Platform; mailto:${contact})`,
      },
      signal: ctrl.signal,
    });
    if (res.status === 403) throw new AppError(403, 'arXiv responded with status 403.');
    if (res.status === 429) throw new AppError(429, 'arXiv is rate limiting requests. Try again later.');
    if (!res.ok) throw new AppError(502, `arXiv responded with status ${res.status}.`);
    return await res.text();
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(502, 'arXiv is unavailable. Try again later.');
  } finally {
    clearTimeout(timer);
  }
}
