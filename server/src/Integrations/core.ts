import { getJson } from './http.js';
import type { PaperRecord, SearchParams, SearchResult } from './types.js';
import { paceProvider } from './rateLimit.js';
import { AppError } from '../Utils/AppError.js';
type Item = { id?: number | string; title?: string; abstract?: string; authors?: string | Array<string | { name?: string }>; yearPublished?: number | string; journals?: Array<{ title?: string }>; fieldOfStudy?: string[] | string | null; keywords?: string[]; subjects?: string[]; downloadUrl?: string; sourceFulltextUrls?: string[]; doi?: string; citations?: number; links?: Array<{ url?: string; type?: string }> };
export async function searchCore(p: SearchParams): Promise<SearchResult> {
  const escapeFieldValue = (value: string) => `"${value.replace(/[\\\"]/g, '\\$&')}"`;
  const queryParts = [p.q, p.keywords].filter(Boolean);
  if (p.author?.trim()) queryParts.push(`authors:${escapeFieldValue(p.author.trim())}`);
  if (p.venue?.trim()) queryParts.push(escapeFieldValue(p.venue.trim()));
  const yearFilters = [
    p.yearFrom ? `yearPublished>=${p.yearFrom}` : '',
    p.yearTo ? `yearPublished<=${p.yearTo}` : '',
  ].filter(Boolean);
  const query = [queryParts.join(' '), ...(yearFilters.length ? [yearFilters.join(' AND ')] : [])].filter(Boolean).join(' AND ').trim();
  if (!query) throw new AppError(400, 'Enter a search query to search CORE.');

  // CORE allows limited unauthenticated API access. Keep requests within its
  // published single-request rate and use the registered key when configured.
  await paceProvider('core', 2100);
  const url = new URL('https://api.core.ac.uk/v3/search/works/');
  url.searchParams.set('q', query);
  url.searchParams.set('limit', String(Math.min(Math.max(p.perPage, 1), 25)));
  url.searchParams.set('offset', String((p.page - 1) * Math.min(Math.max(p.perPage, 1), 25)));
  const headers: Record<string, string> = {};
  const key = process.env.CORE_API_KEY?.trim();
  if (key) headers.Authorization = `Bearer ${key}`;
  const data = await getJson<{ results?: Item[]; totalHits?: number; total?: number }>(url.toString(), headers);
  const results: PaperRecord[] = (data.results || []).map((w) => {
    const authors = Array.isArray(w.authors)
      ? w.authors.map((author) => typeof author === 'string' ? author : author.name || '')
      : (w.authors || '').split(/[,;]|\band\b/);
    const fullTextUrl = w.downloadUrl || w.sourceFulltextUrls?.[0]
      || w.links?.find((link) => /full.?text|download|pdf/i.test(link.type || ''))?.url;
    const coreUrl = w.id ? `https://core.ac.uk/works/${encodeURIComponent(String(w.id))}` : '';
    return {
      title: w.title || 'Untitled', authors: authors.map((author) => author.trim()).filter(Boolean),
      abstract: w.abstract || '', publicationYear: Number(w.yearPublished) || undefined,
      venue: w.journals?.[0]?.title || '', paperType: 'other', DOI: w.doi,
      source: 'core', externalId: String(w.id || w.doi || ''),
      keywords: [...new Set([...(Array.isArray(w.fieldOfStudy) ? w.fieldOfStudy : w.fieldOfStudy ? [w.fieldOfStudy] : []), ...(w.keywords || []), ...(w.subjects || [])].map((value) => value.trim()).filter(Boolean))].slice(0, 30),
      publicationUrl: fullTextUrl || coreUrl, pdfUrl: fullTextUrl || undefined, openAccess: !!fullTextUrl,
      citationCount: w.citations ?? null, referencedWorks: [],
    };
  });
  return {
    results, total: data.totalHits ?? data.total ?? results.length, page: p.page, provider: 'core',
    notes: ['CORE search results come from its open-access research index. This integration caps CORE batches at 25 records per request; use Generate More to continue paging. Full text is linked only when CORE supplies a repository URL.'],
  };
}
