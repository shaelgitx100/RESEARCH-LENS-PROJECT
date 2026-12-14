import { describe, expect, it, vi, beforeEach } from 'vitest';
import { canonicalizeUrl, normalizeIncomingPaper, savePaperForUser } from '../Services/paperSaveService.js';
import { Paper, Project } from '../model/index.js';

describe('Canonical paper normalization', () => {
  it('normalizes papers from Recent Releases, Research Trends, and Paper Discovery with missing optional fields', () => {
    const trendPaper = normalizeIncomingPaper({
      title: '  Deep   Learning in Oncology  ',
      authors: ['Ada Lovelace', '', null, 'Alan Turing'],
      abstract: null,
      venue: null,
      DOI: 'https://doi.org/10.1038/s41586-024-00001-1',
      source: 'openalex',
      externalId: 'https://openalex.org/W123456',
      citationCount: null,
      publicationYear: 2024,
      keywords: ['oncology', '', 'deep learning'],
      publicationUrl: 'https://nature.com/articles/123/#top',
      projectId: '',
    });

    expect(trendPaper.title).toBe('Deep Learning in Oncology');
    expect(trendPaper.authors).toEqual(['Ada Lovelace', 'Alan Turing']);
    expect(trendPaper.abstract).toBe('');
    expect(trendPaper.venue).toBe('');
    expect(trendPaper.doi).toBe('10.1038/s41586-024-00001-1');
    expect(trendPaper.publicationUrl).toBe('https://nature.com/articles/123');
    expect(trendPaper.projectId).toBeUndefined();
    expect(trendPaper.citationCount).toBeUndefined();
  });

  it('allows saving a valid paper without a DOI and rejects empty titles', () => {
    const noDoi = normalizeIncomingPaper({
      title: 'Preprint Without DOI',
      source: 'arxiv',
      externalId: '2401.00001',
    });
    expect(noDoi.title).toBe('Preprint Without DOI');
    expect(noDoi.doi).toBeUndefined();

    expect(() => normalizeIncomingPaper({ title: '   ' })).toThrow(/title is required/i);
  });

  it('canonicalizes valid HTTP/HTTPS URLs and drops non-HTTP URLs', () => {
    expect(canonicalizeUrl('https://arxiv.org/abs/2401.00001/#abstract')).toBe('https://arxiv.org/abs/2401.00001');
    expect(canonicalizeUrl('javascript:alert(1)')).toBe('');
  });
});

describe('savePaperForUser duplicate prevention & ownership', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a new paper when no duplicate exists for the authenticated user', async () => {
    vi.spyOn(Project, 'exists').mockResolvedValue(null);
    vi.spyOn(Paper, 'findOne').mockResolvedValue(null as any);
    const createSpy = vi.spyOn(Paper, 'create').mockResolvedValue({
      _id: 'paper-1',
      title: 'Attention Is All You Need',
      ownerId: 'user-a',
      workspaceId: 'ws-a',
    } as any);

    const res = await savePaperForUser({
      userId: 'user-a',
      workspaceId: 'ws-a',
      rawPaper: {
        title: 'Attention Is All You Need',
        authors: ['Ashish Vaswani'],
        publicationYear: 2017,
        source: 'semanticscholar',
        externalId: 's2-17',
      },
    });

    expect(res.success).toBe(true);
    expect(res.alreadySaved).toBe(false);
    expect(createSpy).toHaveBeenCalledTimes(1);
    const arg = createSpy.mock.calls[0][0] as any;
    expect(arg.ownerId).toBe('user-a');
    expect(arg.workspaceId).toBe('ws-a');
  });

  it('returns alreadySaved=true and safely enriches missing keywords without duplicating', async () => {
    const saveMock = vi.fn().mockResolvedValue(true);
    const existingDoc: any = {
      _id: 'paper-existing',
      title: 'Saved Paper',
      keywords: [],
      abstract: 'Existing user abstract',
      save: saveMock,
    };
    vi.spyOn(Paper, 'findOne').mockResolvedValue(existingDoc);
    const createSpy = vi.spyOn(Paper, 'create');

    const res = await savePaperForUser({
      userId: 'user-a',
      workspaceId: 'ws-a',
      rawPaper: {
        title: 'Saved Paper',
        DOI: '10.1000/xyz',
        keywords: ['transformers'],
      },
    });

    expect(res.alreadySaved).toBe(true);
    expect(createSpy).not.toHaveBeenCalled();
    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(existingDoc.keywords).toEqual(['transformers']);
  });
});
