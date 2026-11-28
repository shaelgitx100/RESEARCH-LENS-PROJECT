import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getJson } from '../Integrations/http.js';
import { searchRecentOpenAlex } from '../Integrations/openAlex.js';
import { searchRecentCrossref } from '../Integrations/crossref.js';

vi.mock('../Integrations/http', () => ({ getJson: vi.fn() }));

describe('recent publication providers', () => {
  beforeEach(() => vi.clearAllMocks());

  it('queries OpenAlex for the requested publication-date window and maps exact dates', async () => {
    vi.mocked(getJson).mockResolvedValueOnce({
      meta: { count: 1 },
      results: [{ id: 'https://openalex.org/W1', title: 'Recent paper', publication_year: 2026, publication_date: '2026-03-08' }],
    });

    const result = await searchRecentOpenAlex('2026-03-08', '2026-03-08', 10);
    const url = new URL(vi.mocked(getJson).mock.calls[0][0]);

    expect(url.searchParams.get('filter')).toBe('from_publication_date:2026-03-08,to_publication_date:2026-03-08');
    expect(url.searchParams.get('sort')).toBe('publication_date:desc');
    expect(url.searchParams.get('per-page')).toBe('10');
    expect(result.results[0]).toMatchObject({ title: 'Recent paper', publicationDate: '2026-03-08' });
  });

  it('uses Crossref publication dates without inventing missing month or day precision', async () => {
    vi.mocked(getJson).mockResolvedValueOnce({
      message: {
        'total-results': 1,
        items: [{
          DOI: '10.1234/example',
          title: ['Recent paper'],
          'published-online': { 'date-parts': [[2026, 3]] },
        }],
      },
    });

    const result = await searchRecentCrossref('2026-03-01', '2026-03-08', 10);
    const url = new URL(vi.mocked(getJson).mock.calls[0][0]);

    expect(url.searchParams.get('filter')).toBe('from-pub-date:2026-03-01,until-pub-date:2026-03-08');
    expect(url.searchParams.get('rows')).toBe('10');
    expect(result.results[0]).toMatchObject({ DOI: '10.1234/example', publicationDate: '2026-03' });
  });
});
