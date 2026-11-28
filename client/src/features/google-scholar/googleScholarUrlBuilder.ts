export interface GoogleScholarSearchOptions {
  query: string;
  language?: string;
  yearFrom?: string | number;
  yearTo?: string | number;
  sortByDate?: boolean;
  exactPhrase?: string;
  author?: string;
  publication?: string;
  includeWords?: string;
  excludedWords?: string;
}

const SCHOLAR_SEARCH_URL = 'https://scholar.google.com/scholar';
const MIN_PUBLICATION_YEAR = 1500;
const MAX_PUBLICATION_YEAR = 2200;

function parseYear(value: string | number | undefined, field: string): number | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value === 'string' && !/^\d{4}$/.test(value)) {
    throw new Error(`${field} must be a four-digit year.`);
  }
  const year = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(year) || year < MIN_PUBLICATION_YEAR || year > MAX_PUBLICATION_YEAR) {
    throw new Error(`${field} must be a year between ${MIN_PUBLICATION_YEAR} and ${MAX_PUBLICATION_YEAR}.`);
  }
  return year;
}

function words(value: string): string[] {
  return Array.from(value.matchAll(/"([^"]+)"|(\S+)/g), (match) => (match[1] || match[2]).trim()).filter(Boolean);
}

export function buildGoogleScholarUrl(options: GoogleScholarSearchOptions): string {
  const query = options.query.trim();
  if (!query) throw new Error('Enter a search topic, paper title, or keyword first.');
  if (query.length > 500) throw new Error('Keep the search query under 500 characters.');

  const language = options.language?.trim() || 'en';
  if (!/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/.test(language)) {
    throw new Error('Choose a valid Scholar interface language.');
  }

  const yearFrom = parseYear(options.yearFrom, 'Starting year');
  const yearTo = parseYear(options.yearTo, 'Ending year');
  if (yearFrom && yearTo && yearFrom > yearTo) {
    throw new Error('Starting year must be less than or equal to ending year.');
  }

  const params = new URLSearchParams({ q: query, hl: language });
  if (yearFrom) params.set('as_ylo', String(yearFrom));
  if (yearTo) params.set('as_yhi', String(yearTo));
  if (options.sortByDate) params.set('scisbd', '1');
  if (options.exactPhrase?.trim()) params.set('as_epq', options.exactPhrase.trim());
  if (options.author?.trim()) params.set('as_sauthors', options.author.trim());
  if (options.publication?.trim()) params.set('as_publication', options.publication.trim());
  if (options.includeWords?.trim()) params.set('as_oq', options.includeWords.trim());

  const excluded = words(options.excludedWords?.trim() || '')
    .map((word) => `-${word.includes(' ') ? `"${word}"` : word}`);
  if (excluded.length) params.set('q', [query, ...excluded].join(' '));

  return `${SCHOLAR_SEARCH_URL}?${params.toString()}`;
}
