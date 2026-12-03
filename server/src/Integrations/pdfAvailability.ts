import type { PaperRecord } from './types.js';

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

export function isPublicHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host === '::1' || host === '0.0.0.0') return false;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

export function extractHtmlPdfUrls(html: string, baseUrl: string): string[] {
  const found: string[] = [];
  const push = (raw?: string) => {
    if (!raw) return;
    try {
      const resolved = new URL(raw.replace(/&amp;/g, '&').trim(), baseUrl).toString();
      if (isPublicHttpUrl(resolved) && !found.includes(resolved)) found.push(resolved);
    } catch {
      // Ignore malformed URLs
    }
  };
  const metaPatterns = [
    /<meta[^>]+name=["']citation_pdf_url["'][^>]+content=["']([^"']+)["']/gi,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']citation_pdf_url["']/gi,
  ];
  for (const re of metaPatterns) {
    for (const m of html.matchAll(re)) push(m[1]);
  }
  for (const m of html.matchAll(/<a[^>]+href=["']([^"']+(?:\.pdf(?:[?#][^"']*)?|\/pdf\/?[^"']*))["']/gi)) {
    push(m[1]);
    if (found.length >= 6) break;
  }
  return found;
}

function normalizeDoiKey(doi?: string): string {
  if (!doi) return '';
  return doi.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').trim().toLowerCase();
}

async function readBoundedBytes(body: ReadableStream<Uint8Array> | null, maxBytes: number): Promise<Buffer> {
  if (!body) return Buffer.alloc(0);
  const reader = body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const buf = Buffer.from(value);
      chunks.push(buf);
      total += buf.length;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks).subarray(0, maxBytes);
}

type ProbeResult =
  | { status: 'pdf'; pdfUrl: string }
  | { status: 'blocked'; pdfUrl: string }
  | { status: 'dead' }
  | { status: 'none' };

async function probePdfCandidate(
  url: string,
  isKnownOaCandidate: boolean,
  depth = 0,
  visited = new Set<string>(),
): Promise<ProbeResult> {
  if (!isPublicHttpUrl(url) || visited.has(url)) return { status: 'none' };
  visited.add(url);

  const attemptFetch = async (useRange: boolean) => {
    const headers: Record<string, string> = {
      Accept: 'application/pdf,text/html;q=0.9,*/*;q=0.8',
      'User-Agent': BROWSER_UA,
    };
    if (useRange) headers.Range = 'bytes=0-2047';
    return fetch(url, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(3500),
    });
  };

  try {
    let res = await attemptFetch(true);
    if (res.status === 416) {
      await res.body?.cancel().catch(() => {});
      res = await attemptFetch(false);
    }
    if (res.status === 404 || res.status === 410) {
      await res.body?.cancel().catch(() => {});
      return { status: 'dead' };
    }
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      await res.body?.cancel().catch(() => {});
      return isKnownOaCandidate ? { status: 'blocked', pdfUrl: url } : { status: 'none' };
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return { status: 'none' };
    }

    const finalUrl = res.url && isPublicHttpUrl(res.url) ? res.url : url;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();

    if (contentType.includes('application/pdf')) {
      const head = await readBoundedBytes(res.body, 1024);
      const textStart = head.subarray(0, 64).toString('utf8').trimStart();
      if (head.subarray(0, 5).toString('ascii') === '%PDF-' || (!textStart.startsWith('<!') && !textStart.startsWith('<html'))) {
        return { status: 'pdf', pdfUrl: finalUrl };
      }
      return isKnownOaCandidate ? { status: 'blocked', pdfUrl: finalUrl } : { status: 'none' };
    }

    if (contentType.includes('text/html')) {
      const htmlBuf = await readBoundedBytes(res.body, 140000);
      if (htmlBuf.subarray(0, 5).toString('ascii') === '%PDF-') return { status: 'pdf', pdfUrl: finalUrl };
      if (depth === 0) {
        const html = htmlBuf.toString('utf8');
        const extracted = extractHtmlPdfUrls(html, finalUrl).slice(0, 3);
        for (const nextUrl of extracted) {
          const verified = await probePdfCandidate(nextUrl, isKnownOaCandidate, 1, visited);
          if (verified.status === 'pdf' || verified.status === 'blocked') return verified;
        }
      }
      // If a known OA PDF endpoint (e.g. Nature .pdf or publisher PDF viewer) returned an HTML cookie/JS gate,
      // it is still downloadable in the user's browser.
      if (isKnownOaCandidate && (/\.pdf(?:$|[?#])/i.test(finalUrl) || /pdf/i.test(finalUrl))) {
        return { status: 'blocked', pdfUrl: finalUrl };
      }
      return { status: 'none' };
    }

    const head = await readBoundedBytes(res.body, 512);
    if (head.subarray(0, 5).toString('ascii') === '%PDF-') return { status: 'pdf', pdfUrl: finalUrl };
    return { status: 'none' };
  } catch {
    return isKnownOaCandidate ? { status: 'blocked', pdfUrl: url } : { status: 'none' };
  }
}

async function fetchBatchDoiCandidates(dois: string[]): Promise<Map<string, string[]>> {
  const byDoi = new Map<string, string[]>();
  if (!dois.length) return byDoi;

  const add = (doi: string, url?: string | null) => {
    const key = normalizeDoiKey(doi);
    if (!key || !url || !isPublicHttpUrl(url)) return;
    const list = byDoi.get(key) || [];
    if (!list.includes(url)) list.push(url);
    byDoi.set(key, list);
  };

  const uniqueDois = [...new Set(dois.map(normalizeDoiKey).filter(Boolean))].slice(0, 25);
  if (!uniqueDois.length) return byDoi;

  const oaFilter = uniqueDois.map((d) => `https://doi.org/${d}`).join('|');
  const politeEmail = (process.env.OPENALEX_EMAIL || process.env.ADMIN_EMAIL || process.env.EMAIL_FROM || 'support@researchlens.app').trim();

  const [oaRes, s2Res] = await Promise.allSettled([
    fetch(`https://api.openalex.org/works?filter=doi:${encodeURIComponent(oaFilter)}&per-page=25&select=doi,best_oa_location,primary_location,locations,open_access&mailto=${encodeURIComponent(politeEmail)}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'ResearchLens/1.0' },
      signal: AbortSignal.timeout(3500),
    }).then((r) => (r.ok ? r.json() : null)),
    fetch('https://api.semanticscholar.org/graph/v1/paper/batch?fields=externalIds,openAccessPdf', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'ResearchLens/1.0',
        ...(process.env.SEMANTIC_SCHOLAR_API_KEY ? { 'x-api-key': process.env.SEMANTIC_SCHOLAR_API_KEY } : {}),
      },
      body: JSON.stringify({ ids: uniqueDois.map((d) => `DOI:${d}`) }),
      signal: AbortSignal.timeout(3500),
    }).then((r) => (r.ok ? r.json() : null)),
  ]);

  if (oaRes.status === 'fulfilled' && oaRes.value) {
    const works = (oaRes.value as { results?: Array<{
      doi?: string;
      best_oa_location?: { pdf_url?: string };
      primary_location?: { pdf_url?: string };
      locations?: Array<{ pdf_url?: string }>;
      open_access?: { is_oa?: boolean; oa_url?: string };
    }> }).results || [];
    for (const w of works) {
      if (!w.doi) continue;
      add(w.doi, w.best_oa_location?.pdf_url);
      add(w.doi, w.primary_location?.pdf_url);
      for (const loc of w.locations || []) {
        if (loc.pdf_url) add(w.doi, loc.pdf_url);
      }
      if (w.open_access?.is_oa) add(w.doi, w.open_access?.oa_url);
    }
  }

  if (s2Res.status === 'fulfilled' && Array.isArray(s2Res.value)) {
    for (const item of s2Res.value as Array<{ externalIds?: { DOI?: string }; openAccessPdf?: { url?: string } } | null>) {
      if (!item?.externalIds?.DOI || !item.openAccessPdf?.url) continue;
      add(item.externalIds.DOI, item.openAccessPdf.url);
    }
  }

  return byDoi;
}

export async function enrichAndVerifyPdfAvailability(papers: PaperRecord[]): Promise<PaperRecord[]> {
  if (!papers.length) return papers;

  const dois = papers.map((p) => p.DOI).filter((d): d is string => Boolean(d));
  const batchDoiMap = await fetchBatchDoiCandidates(dois);

  const results = new Array<PaperRecord>(papers.length);
  let cursor = 0;
  const concurrency = Math.min(6, papers.length);

  const worker = async () => {
    while (cursor < papers.length) {
      const idx = cursor++;
      const paper = papers[idx];
      const knownOaCandidates: string[] = [];
      const fallbackCandidates: string[] = [];
      const addOa = (u?: string) => {
        if (u && isPublicHttpUrl(u) && !knownOaCandidates.includes(u)) knownOaCandidates.push(u);
      };
      const addFallback = (u?: string) => {
        if (u && isPublicHttpUrl(u) && !knownOaCandidates.includes(u) && !fallbackCandidates.includes(u)) {
          fallbackCandidates.push(u);
        }
      };

      if (paper.pdfUrl) addOa(paper.pdfUrl);
      const arxivMatch = (paper.publicationUrl || paper.pdfUrl || '').match(/^https?:\/\/arxiv\.org\/abs\/([^?#]+)/i);
      if (arxivMatch?.[1]) addOa(`https://arxiv.org/pdf/${arxivMatch[1]}.pdf`);

      const doiKey = normalizeDoiKey(paper.DOI);
      if (doiKey) {
        for (const u of batchDoiMap.get(doiKey) || []) addOa(u);
      }
      addFallback(paper.publicationUrl);
      if (doiKey && knownOaCandidates.length + fallbackCandidates.length < 3) {
        addFallback(`https://doi.org/${doiKey}`);
      }

      let verifiedPdfUrl: string | undefined;
      let fallbackOaUrl: string | undefined;

      for (const candidate of knownOaCandidates.slice(0, 5)) {
        const res = await probePdfCandidate(candidate, true);
        if (res.status === 'pdf') {
          verifiedPdfUrl = res.pdfUrl;
          break;
        }
        if (res.status === 'blocked' && !fallbackOaUrl) {
          fallbackOaUrl = res.pdfUrl;
        }
      }

      if (!verifiedPdfUrl) {
        for (const candidate of fallbackCandidates.slice(0, 2)) {
          const res = await probePdfCandidate(candidate, false);
          if (res.status === 'pdf') {
            verifiedPdfUrl = res.pdfUrl;
            break;
          }
        }
      }

      const finalPdfUrl = verifiedPdfUrl || fallbackOaUrl;
      results[idx] = {
        ...paper,
        pdfUrl: finalPdfUrl,
        pdfDownloadable: Boolean(finalPdfUrl),
        openAccess: paper.openAccess || Boolean(finalPdfUrl),
      };
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}
