export interface DiscoverablePaperInput {
  title: string;
  authors?: string[];
  abstract?: string;
  publicationYear?: number;
  publicationDate?: string;
  venue?: string;
  doi?: string;
  DOI?: string;
  externalId?: string;
  source?: string;
  publicationUrl?: string;
  pdfUrl?: string;
  submittedSourceUrl?: string;
  paperType?: string;
  keywords?: string[];
  citationCount?: number | null;
  referenceCount?: number | null;
  referencedWorks?: string[];
  openAccess?: boolean;
}

export interface SavePaperResult {
  success: boolean;
  alreadySaved: boolean;
  message: string;
  paper: any;
}

const inflightSaves = new Map<string, Promise<SavePaperResult>>();

export function getCanonicalPaperKey(paper: DiscoverablePaperInput): string {
  const doi = (paper.doi || paper.DOI || '').trim().toLowerCase().replace(/^https?:\/\/(?:dx\.)?doi\.org\//, '');
  if (doi) return `doi:${doi}`;
  if (paper.externalId && paper.externalId.trim()) {
    return `ext:${(paper.source || '').toLowerCase()}:${paper.externalId.trim().toLowerCase()}`;
  }
  if (paper.publicationUrl && paper.publicationUrl.trim()) {
    return `url:${paper.publicationUrl.trim().toLowerCase().replace(/\/+$/, '')}`;
  }
  const year = paper.publicationYear ? String(paper.publicationYear) : paper.publicationDate?.slice(0, 4) || '';
  return `title:${(paper.title || '').trim().toLowerCase()}:${year}`;
}

export function normalizePaperPayload(paper: DiscoverablePaperInput, defaultSource = 'manual', projectId?: string) {
  const title = (paper.title || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  const yearCandidate =
    typeof paper.publicationYear === 'number' && Number.isInteger(paper.publicationYear)
      ? paper.publicationYear
      : paper.publicationDate && /^\d{4}/.test(paper.publicationDate)
        ? Number(paper.publicationDate.slice(0, 4))
        : undefined;
  const publicationYear =
    yearCandidate !== undefined && yearCandidate >= 1500 && yearCandidate <= 2200 ? yearCandidate : undefined;

  const doi = (paper.doi || paper.DOI || '').trim() || undefined;
  const source = (paper.source || defaultSource || 'manual').trim().slice(0, 100);
  const publicationUrl = (paper.publicationUrl || '').trim();
  const submittedSourceUrl =
    paper.submittedSourceUrl && paper.submittedSourceUrl.trim().startsWith('https://')
      ? paper.submittedSourceUrl.trim()
      : undefined;

  return {
    title,
    authors: Array.isArray(paper.authors)
      ? paper.authors.filter((a) => typeof a === 'string' && a.trim().length > 0).slice(0, 100)
      : [],
    abstract: typeof paper.abstract === 'string' ? paper.abstract.trim().slice(0, 50_000) : '',
    ...(publicationYear !== undefined ? { publicationYear } : {}),
    venue: typeof paper.venue === 'string' ? paper.venue.trim().slice(0, 500) : '',
    ...(doi ? { doi } : {}),
    source,
    ...(paper.externalId && paper.externalId.trim() ? { externalId: paper.externalId.trim().slice(0, 500) } : {}),
    keywords: Array.isArray(paper.keywords)
      ? paper.keywords.filter((k) => typeof k === 'string' && k.trim().length > 0).slice(0, 100)
      : [],
    publicationUrl,
    ...(submittedSourceUrl ? { submittedSourceUrl } : {}),
    ...(paper.paperType ? { paperType: paper.paperType.slice(0, 100) } : {}),
    ...(typeof paper.citationCount === 'number' && paper.citationCount >= 0
      ? { citationCount: Math.floor(paper.citationCount) }
      : {}),
    ...(typeof paper.referenceCount === 'number' && paper.referenceCount >= 0
      ? { referenceCount: Math.floor(paper.referenceCount) }
      : {}),
    ...(Array.isArray(paper.referencedWorks) ? { referencedWorks: paper.referencedWorks.slice(0, 1500) } : {}),
    ...(typeof paper.openAccess === 'boolean' ? { openAccess: paper.openAccess } : {}),
    ...(projectId && /^[a-f\d]{24}$/i.test(projectId) ? { projectId } : {}),
  };
}

export async function savePaperToLibrary(
  paper: DiscoverablePaperInput,
  options: {
    headers: Record<string, string>;
    defaultSource?: string;
    projectId?: string;
  },
): Promise<SavePaperResult> {
  const payload = normalizePaperPayload(paper, options.defaultSource, options.projectId);
  if (!payload.title) {
    throw new Error('Cannot save a paper without a title.');
  }

  const dedupKey = `${options.headers['X-Workspace-Id'] || 'default'}:${getCanonicalPaperKey(paper)}`;
  const existingRequest = inflightSaves.get(dedupKey);
  if (existingRequest) {
    return existingRequest;
  }

  const requestPromise = (async (): Promise<SavePaperResult> => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch('/api/papers', {
        method: 'POST',
        headers: {
          ...options.headers,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify(payload),
      });

      const rawText = await response.text();
      let data: any = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Your session has expired. Please sign in again to save papers.');
        }
        if (response.status === 503) {
          throw new Error(data?.error || 'Database service is temporarily unavailable. Please try again in a moment.');
        }
        if (response.status === 504) {
          throw new Error('Server timed out (504) while saving this paper. Please retry.');
        }
        throw new Error(data?.error || data?.message || `Could not save paper (HTTP ${response.status}).`);
      }

      if (!data?.paper) {
        throw new Error('The server did not confirm the saved paper record.');
      }

      return {
        success: true,
        alreadySaved: Boolean(data.alreadySaved),
        message: data.message || (data.alreadySaved ? 'Already in your Literature Library.' : 'Paper saved to Literature Library.'),
        paper: data.paper,
      };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new Error('Saving paper timed out. Please check your connection and retry.');
      }
      throw err;
    } finally {
      window.clearTimeout(timeoutId);
      inflightSaves.delete(dedupKey);
    }
  })();

  inflightSaves.set(dedupKey, requestPromise);
  return requestPromise;
}
