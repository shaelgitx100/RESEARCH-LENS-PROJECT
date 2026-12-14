import { Paper, Project } from '../model/index.js';
import { identifiersFromSource, normalizeDoi } from '../Integrations/publicationIdentifiers.js';
import { enqueuePaperEnrichment } from './paperEnrichmentService.js';
import { AppError } from '../Utils/AppError.js';

export interface NormalizedPaperInput {
  title: string;
  authors: string[];
  abstract: string;
  publicationYear?: number;
  venue: string;
  doi?: string;
  source?: string;
  externalId?: string;
  keywords: string[];
  publicationUrl: string;
  submittedSourceUrl?: string;
  paperType?: string;
  citationCount?: number | null;
  referenceCount?: number | null;
  referencedWorks?: string[];
  openAccess?: boolean;
  projectId?: string;
}

const doiQuery = (doi: string) => {
  const escaped = doi.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^(?:doi:\\s*|https?://(?:dx\\.)?doi\\.org/)?${escaped}$`, 'i');
};

export function canonicalizeUrl(raw?: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    url.hash = '';
    return url.toString().replace(/\/+$/, '').slice(0, 1000);
  } catch {
    return '';
  }
}

function displayProvider(source?: string): string | undefined {
  const provider = source?.toLowerCase().replace(/[\s_-]/g, '');
  if (provider === 'openalex') return 'OpenAlex';
  if (provider === 'semanticscholar') return 'Semantic Scholar';
  if (provider === 'crossref') return 'Crossref';
  if (provider === 'arxiv') return 'arXiv';
  if (provider === 'pubmed') return 'PubMed';
  return undefined;
}

function metadataSeed(source?: string, externalId?: string, doi?: string) {
  const identifiers = identifiersFromSource(source, externalId);
  const trusted = Boolean(displayProvider(source) && (externalId || doi));
  return {
    ...(Object.keys(identifiers).length ? { identifiers } : {}),
    metadataStatus: trusted ? 'matched' : 'pending',
    metadataProvider: trusted ? displayProvider(source) : undefined,
    metadataVerificationMethod: trusted ? 'source' : undefined,
    metadataAttempts: 0,
    ...(trusted ? { metadataLastEnrichedAt: new Date() } : {}),
  };
}

export function normalizeIncomingPaper(raw: Record<string, unknown>): NormalizedPaperInput {
  const rawTitle = typeof raw.title === 'string' ? raw.title.replace(/\s+/g, ' ').trim() : '';
  if (!rawTitle) {
    throw new AppError(400, 'Paper title is required to save to your Literature Library.');
  }

  const authors = Array.isArray(raw.authors)
    ? raw.authors
        .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
        .map((a) => a.trim().slice(0, 160))
        .slice(0, 100)
    : [];

  const keywords = Array.isArray(raw.keywords)
    ? raw.keywords
        .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
        .map((k) => k.trim().slice(0, 120))
        .slice(0, 100)
    : [];

  const abstract = typeof raw.abstract === 'string' ? raw.abstract.trim().slice(0, 50_000) : '';
  const venue = typeof raw.venue === 'string' ? raw.venue.trim().slice(0, 500) : '';
  const source = typeof raw.source === 'string' && raw.source.trim() ? raw.source.trim().slice(0, 100) : 'manual';
  const externalId = typeof raw.externalId === 'string' && raw.externalId.trim() ? raw.externalId.trim().slice(0, 500) : undefined;
  const rawDoi = typeof raw.doi === 'string' ? raw.doi : typeof raw.DOI === 'string' ? raw.DOI : '';
  const doi = rawDoi.trim() ? normalizeDoi(rawDoi.trim()) : undefined;

  const yearNum = Number(raw.publicationYear);
  const publicationYear =
    Number.isInteger(yearNum) && yearNum >= 1500 && yearNum <= 2200 ? yearNum : undefined;

  const citNum = raw.citationCount === null || raw.citationCount === undefined ? null : Number(raw.citationCount);
  const citationCount = citNum !== null && Number.isFinite(citNum) && citNum >= 0 ? Math.floor(citNum) : undefined;

  const refNum = raw.referenceCount === null || raw.referenceCount === undefined ? null : Number(raw.referenceCount);
  const referenceCount = refNum !== null && Number.isFinite(refNum) && refNum >= 0 ? Math.floor(refNum) : undefined;

  const referencedWorks = Array.isArray(raw.referencedWorks)
    ? raw.referencedWorks.filter((w): w is string => typeof w === 'string' && w.trim().length > 0).slice(0, 1500)
    : undefined;

  const publicationUrl = canonicalizeUrl(raw.publicationUrl);
  const submittedRaw = canonicalizeUrl(raw.submittedSourceUrl);
  const submittedSourceUrl = submittedRaw.startsWith('https://') ? submittedRaw : undefined;
  const paperType = typeof raw.paperType === 'string' && raw.paperType.trim() ? raw.paperType.trim().slice(0, 100) : undefined;
  const openAccess = typeof raw.openAccess === 'boolean' ? raw.openAccess : undefined;

  const rawProjectId = typeof raw.projectId === 'string' ? raw.projectId.trim() : '';
  const projectId = /^[a-f\d]{24}$/i.test(rawProjectId) ? rawProjectId : undefined;

  return {
    title: rawTitle.slice(0, 500),
    authors,
    abstract,
    ...(publicationYear !== undefined ? { publicationYear } : {}),
    venue,
    ...(doi ? { doi } : {}),
    source,
    ...(externalId ? { externalId } : {}),
    keywords,
    publicationUrl,
    ...(submittedSourceUrl ? { submittedSourceUrl } : {}),
    ...(paperType ? { paperType } : {}),
    ...(citationCount !== undefined ? { citationCount } : {}),
    ...(referenceCount !== undefined ? { referenceCount } : {}),
    ...(referencedWorks ? { referencedWorks } : {}),
    ...(openAccess !== undefined ? { openAccess } : {}),
    ...(projectId ? { projectId } : {}),
  };
}

export async function savePaperForUser(params: {
  userId: string;
  workspaceId: string;
  rawPaper: Record<string, unknown>;
}) {
  const data = normalizeIncomingPaper(params.rawPaper);

  if (data.projectId) {
    const projectExists = await Project.exists({
      _id: data.projectId,
      ownerId: params.userId,
      workspaceId: params.workspaceId,
    });
    if (!projectExists) {
      throw new AppError(404, 'Selected project was not found in your workspace.');
    }
  }

  // Build ordered identity match conditions:
  // 1) DOI  2) externalId (+ source)  3) canonicalized publicationUrl  4) normalized title (+ publicationYear)
  const identityConditions: Record<string, unknown>[] = [];
  if (data.doi) {
    identityConditions.push({ doi: doiQuery(data.doi) });
  }
  if (data.externalId) {
    identityConditions.push(
      data.source ? { externalId: data.externalId, source: data.source } : { externalId: data.externalId },
    );
  }
  if (data.publicationUrl) {
    identityConditions.push({ publicationUrl: data.publicationUrl });
  }
  const escapedTitle = data.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  identityConditions.push(
    data.publicationYear
      ? { title: new RegExp(`^${escapedTitle}$`, 'i'), publicationYear: data.publicationYear }
      : { title: new RegExp(`^${escapedTitle}$`, 'i') },
  );

  const existing = await Paper.findOne({
    ownerId: params.userId,
    workspaceId: params.workspaceId,
    $or: identityConditions,
  });

  if (existing) {
    let changed = false;
    if ((!existing.keywords || existing.keywords.length === 0) && data.keywords.length > 0) {
      existing.keywords = data.keywords;
      changed = true;
    }
    if (!existing.abstract && data.abstract) {
      existing.abstract = data.abstract;
      changed = true;
    }
    if (!existing.publicationUrl && data.publicationUrl) {
      existing.publicationUrl = data.publicationUrl;
      changed = true;
    }
    if (!existing.doi && data.doi) {
      existing.doi = data.doi;
      changed = true;
    }
    if (changed) {
      await existing.save();
    }
    return {
      success: true,
      alreadySaved: true,
      message: 'Paper already exists in your Literature Library.',
      paper: existing,
    };
  }

  const paper = await Paper.create({
    ...data,
    ...metadataSeed(data.source, data.externalId, data.doi),
    workspaceId: params.workspaceId,
    ownerId: params.userId,
  });

  enqueuePaperEnrichment(String(params.userId), String(paper._id));

  return {
    success: true,
    alreadySaved: false,
    message: 'Paper saved to Literature Library.',
    paper,
  };
}
