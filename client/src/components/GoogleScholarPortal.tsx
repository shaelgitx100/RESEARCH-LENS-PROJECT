import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowUpRight, BookOpen, Bookmark, Check, ChevronDown, Clock3, ExternalLink,
  FileText, Loader2, Search, Users, X, Calendar, Quote, Download,
  Globe, ChevronLeft, ChevronRight, Sparkles, AlertCircle, Heart,
} from 'lucide-react';
import { buildGoogleScholarUrl } from '../features/google-scholar/googleScholarUrlBuilder';
import { api, qs } from '../services/api';
import { paperFavoriteKey } from '../utils/paperFavoriteKey';
import './google-scholar-portal.css';

const quickSearches = [
  'Artificial Intelligence', 'Machine Learning', 'Deep Learning', 'Medical Imaging',
  'Computer Vision', 'Natural Language Processing', 'Data Science', 'Research Methodology',
];

const languages = [
  ['en', 'English'], ['bn', 'Bengali'], ['es', 'Spanish'], ['fr', 'French'],
  ['de', 'German'], ['ja', 'Japanese'], ['zh-CN', 'Chinese'],
];

/** A paper result from the search endpoint. */
interface SearchPaper {
  title: string;
  authors: string[];
  abstract: string;
  publicationYear?: number;
  venue: string;
  DOI?: string;
  source: string;
  externalId?: string;
  keywords: string[];
  publicationUrl: string;
  pdfUrl?: string;
  pdfDownloadable?: boolean;
  openAccess: boolean;
  citationCount: number | null;
  referenceCount: number | null;
  institutions?: string[];
  paperType?: string;
}

interface SearchResponse {
  provider: string;
  results: SearchPaper[];
  total: number;
  page: number;
  notes: string[];
}

interface GoogleScholarPortalProps {
  initialQuery?: string;
  onSavePaper?: (paper: SearchPaper) => Promise<void> | void;
  onDownloadPdf?: (paper: SearchPaper) => Promise<void> | void;
  isPdfDownloadable?: (paper: SearchPaper) => boolean;
  downloadingPdfKey?: string;
  favoriteKeys?: Set<string>;
  onToggleFavorite?: (paper: SearchPaper) => void;
}

export default function GoogleScholarPortal({
  initialQuery = '',
  onSavePaper,
  onDownloadPdf,
  isPdfDownloadable,
  downloadingPdfKey = '',
  favoriteKeys = new Set<string>(),
  onToggleFavorite,
}: GoogleScholarPortalProps) {
  const [query, setQuery] = useState(initialQuery);
  useEffect(() => {
    if (initialQuery) setQuery(initialQuery);
  }, [initialQuery]);
  const [language, setLanguage] = useState('en');
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [sortByDate, setSortByDate] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [exactPhrase, setExactPhrase] = useState('');
  const [author, setAuthor] = useState('');
  const [publication, setPublication] = useState('');
  const [includeWords, setIncludeWords] = useState('');
  const [excludedWords, setExcludedWords] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [error, setError] = useState('');

  /* ── inline results state ── */
  const [results, setResults] = useState<SearchPaper[]>([]);
  const [totalResults, setTotalResults] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [searching, setSearching] = useState(false);
  const [searchPerformed, setSearchPerformed] = useState(false);
  const [providerName, setProviderName] = useState('');
  const [expandedAbstract, setExpandedAbstract] = useState<string | null>(null);
  const [savedKeys, setSavedKeys] = useState<Record<string, 'saving' | 'saved'>>({});

  const perPage = 50;
  const totalPages = Math.ceil(totalResults / perPage);

  /** Build the Scholar URL for fallback link. */
  const buildScholarUrl = () => {
    try {
      return buildGoogleScholarUrl({
        query, language, yearFrom, yearTo, sortByDate,
        exactPhrase, author, publication, includeWords, excludedWords,
      });
    } catch {
      return '';
    }
  };

  /** Fetch search results from backend OpenAlex endpoint. */
  const fetchResults = async (page: number) => {
    setSearching(true);
    setError('');
    try {
      const searchQuery = [
        query.trim(),
        exactPhrase ? `"${exactPhrase}"` : '',
        includeWords,
      ].filter(Boolean).join(' ');

      // Build exclude words into query
      const excludeTerms = excludedWords.trim()
        ? excludedWords.trim().split(/\s+/).map(w => `-${w}`).join(' ')
        : '';
      const fullQuery = [searchQuery, excludeTerms].filter(Boolean).join(' ');

      const params: Record<string, string | number | undefined> = {
        provider: 'openalex',
        q: fullQuery || undefined,
        author: author.trim() || undefined,
        venue: publication.trim() || undefined,
        yearFrom: yearFrom || undefined,
        yearTo: yearTo || undefined,
        sortBy: sortByDate ? 'recent' : 'citations',
        topPublished: 'true',
        page,
        perPage,
      };

      const data = await api.get<SearchResponse>(`/papers/search${qs(params)}`);
      setResults(data.results);
      setTotalResults(data.total);
      setCurrentPage(page);
      setProviderName(data.provider || 'OpenAlex');
      setSearchPerformed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed. Try again.');
      setResults([]);
      setTotalResults(0);
    } finally {
      setSearching(false);
    }
  };

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    const trimmed = query.trim();
    if (!trimmed && !author.trim()) {
      setError('Enter a search topic, paper title, keyword, or author.');
      return;
    }

    setHistory((current) => [trimmed, ...current.filter((item) => item !== trimmed)].slice(0, 6));
    fetchResults(1);
  };

  const clearSearch = () => {
    setQuery('');
    setError('');
    setResults([]);
    setTotalResults(0);
    setSearchPerformed(false);
    setExpandedAbstract(null);
  };

  const goToPage = (page: number) => {
    if (page >= 1 && page <= totalPages) fetchResults(page);
  };

  const scholarUrl = buildScholarUrl();

  return (
    <section className="google-scholar-portal" aria-labelledby="google-scholar-heading">
      <div className="google-scholar-heading">
        <div className="google-scholar-brand-mark" aria-hidden="true"><BookOpen size={19} /></div>
        <div>
          <div className="section-kicker">ACADEMIC SEARCH ENGINE</div>
          <h2 id="google-scholar-heading">Paper Discovery</h2>
          <p>Search millions of scholarly publications powered by OpenAlex. Results appear right here — no external tabs needed.</p>
        </div>
      </div>

      <form className="google-scholar-form" onSubmit={submitSearch}>
        <label className="google-scholar-query-label" htmlFor="google-scholar-query">Search academic papers</label>
        <div className="google-scholar-query-row">
          <Search size={18} aria-hidden="true" />
          <input
            id="google-scholar-query"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setError(''); }}
            placeholder="Search research papers, authors, publications, and academic topics..."
            autoComplete="off"
          />
          {query && <button type="button" className="google-scholar-clear" onClick={clearSearch} aria-label="Clear search"><X size={16} /></button>}
          <button className="button primary" type="submit" disabled={searching}>
            {searching ? <><Loader2 size={15} className="scholar-spin" /> Searching…</> : <>Search <Sparkles size={14} /></>}
          </button>
        </div>

        <div className="google-scholar-filters">
          <label>Language
            <select value={language} onChange={(event) => setLanguage(event.target.value)}>
              {languages.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          <label>Published since
            <input type="number" min="1500" max="2200" inputMode="numeric" placeholder="Any year" value={yearFrom} onChange={(event) => setYearFrom(event.target.value)} />
          </label>
          <label>Until
            <input type="number" min="1500" max="2200" inputMode="numeric" placeholder="Any year" value={yearTo} onChange={(event) => setYearTo(event.target.value)} />
          </label>
          <label>Sort by
            <select value={sortByDate ? 'date' : 'relevance'} onChange={(event) => setSortByDate(event.target.value === 'date')}>
              <option value="relevance">Relevance</option>
              <option value="date">Date</option>
            </select>
          </label>
        </div>

        <button className="google-scholar-advanced-toggle" type="button" aria-expanded={advancedOpen} onClick={() => setAdvancedOpen((open) => !open)}>
          Advanced search <ChevronDown size={15} className={advancedOpen ? 'expanded' : ''} />
        </button>
        {advancedOpen && <div className="google-scholar-advanced-grid">
          <label>Exact phrase<input value={exactPhrase} onChange={(event) => setExactPhrase(event.target.value)} placeholder="e.g. climate change adaptation" /></label>
          <label>Author<input value={author} onChange={(event) => setAuthor(event.target.value)} placeholder="e.g. A Smith" /></label>
          <label>Publication or journal<input value={publication} onChange={(event) => setPublication(event.target.value)} placeholder="Journal or conference name" /></label>
          <label>Include any of these words<input value={includeWords} onChange={(event) => setIncludeWords(event.target.value)} placeholder="One or more words" /></label>
          <label className="google-scholar-excluded">Exclude words<input value={excludedWords} onChange={(event) => setExcludedWords(event.target.value)} placeholder="Words or quoted phrases to omit" /></label>
        </div>}
      </form>

      <div className="google-scholar-quick-searches" aria-label="Suggested academic searches">
        <span>Quick searches</span>
        <div>{quickSearches.map((suggestion) => <button type="button" key={suggestion} onClick={() => { setQuery(suggestion); setError(''); }}>{suggestion}</button>)}</div>
      </div>

      {history.length > 0 && <div className="google-scholar-history">
        <div className="google-scholar-history-title"><Clock3 size={14} /> Recent searches <button type="button" onClick={() => setHistory([])}>Clear history</button></div>
        <div>{history.map((item) => <button type="button" key={item} onClick={() => setQuery(item)}>{item}</button>)}</div>
      </div>}

      {error && <p className="google-scholar-feedback error" role="alert"><AlertCircle size={13} /> {error}</p>}

      {/* ── Inline Results ── */}
      {searching && (
        <div className="scholar-results-loading">
          <Loader2 size={28} className="scholar-spin" />
          <span>Searching academic databases…</span>
        </div>
      )}

      {searchPerformed && !searching && (
        <div className="scholar-results-container">
          <div className="scholar-results-header">
            <div className="scholar-results-count">
              <FileText size={15} />
              <span><strong>{totalResults.toLocaleString()}</strong> results found</span>
              <span className="scholar-results-provider">via {providerName}</span>
            </div>
            {scholarUrl && (
              <a className="scholar-open-external" href={scholarUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={13} /> Also search Google Scholar
              </a>
            )}
          </div>

          {results.length === 0 && (
            <div className="scholar-no-results">
              <Search size={32} />
              <p>No papers matched your search. Try different keywords or broader filters.</p>
            </div>
          )}

          <div className="scholar-results-list">
            {results.map((paper, idx) => {
              const key = paper.externalId || `${paper.title}-${idx}`;
              const isExpanded = expandedAbstract === key;
              return (
                <article key={key} className="scholar-result-card">
                  <div className="scholar-result-main">
                    <h3 className="scholar-result-title">
                      {paper.publicationUrl ? (
                        <a href={paper.publicationUrl} target="_blank" rel="noopener noreferrer">{paper.title}</a>
                      ) : paper.title}
                    </h3>

                    <div className="scholar-result-meta">
                      {paper.authors.length > 0 && (
                        <span className="scholar-meta-item"><Users size={12} /> {paper.authors.slice(0, 4).join(', ')}{paper.authors.length > 4 ? ` +${paper.authors.length - 4}` : ''}</span>
                      )}
                      {paper.publicationYear && (
                        <span className="scholar-meta-item"><Calendar size={12} /> {paper.publicationYear}</span>
                      )}
                      {paper.venue && (
                        <span className="scholar-meta-item scholar-meta-venue"><FileText size={12} /> {paper.venue}</span>
                      )}
                    </div>

                    {paper.abstract && (
                      <div className="scholar-result-abstract">
                        <p>{isExpanded ? paper.abstract : paper.abstract.slice(0, 220) + (paper.abstract.length > 220 ? '…' : '')}</p>
                        {paper.abstract.length > 220 && (
                          <button type="button" className="scholar-abstract-toggle" onClick={() => setExpandedAbstract(isExpanded ? null : key)}>
                            {isExpanded ? 'Show less' : 'Read more'}
                          </button>
                        )}
                      </div>
                    )}

                    {paper.keywords.length > 0 && (
                      <div className="scholar-result-keywords">
                        {paper.keywords.slice(0, 5).map((kw) => <span key={kw} className="scholar-keyword-tag">{kw}</span>)}
                        {paper.keywords.length > 5 && <span className="scholar-keyword-more">+{paper.keywords.length - 5}</span>}
                      </div>
                    )}
                  </div>

                  <div className="scholar-result-stats">
                    {paper.citationCount != null && (
                      <div className="scholar-stat" title="Citations">
                        <Quote size={13} />
                        <span>{paper.citationCount.toLocaleString()}</span>
                        <small>citations</small>
                      </div>
                    )}
                    {(() => {
                      const pdfKey = String(paper.externalId || paper.DOI || paper.title);
                      const downloadable = isPdfDownloadable ? isPdfDownloadable(paper) : (typeof paper.pdfDownloadable === 'boolean' ? paper.pdfDownloadable : Boolean(paper.pdfUrl));
                      const saveState = savedKeys[pdfKey];
                      return (
                        <>
                          {onToggleFavorite && (() => {
                            const favoriteKey = paperFavoriteKey(paper);
                            const isFavorite = favoriteKeys.has(favoriteKey);
                            return <button type="button" className={'button secondary scholar-favorite-button'+(isFavorite?' is-favorite':'')} aria-pressed={isFavorite} aria-label={`${isFavorite?'Remove':'Add'} ${paper.title} ${isFavorite?'from':'to'} favorites`} onClick={() => onToggleFavorite(paper)}><Heart size={13} fill={isFavorite ? 'currentColor' : 'none'} />{isFavorite ? 'Favorited' : 'Add favorite'}</button>;
                          })()}
                          <span className={'pdf-status-badge ' + (downloadable ? 'is-available' : 'is-unavailable')}>
                            <i className="pdf-status-dot" aria-hidden="true" />
                            {downloadable ? 'Download available' : 'Not available for download'}
                          </span>
                          {onSavePaper && (
                            <button
                              type="button"
                              className="button secondary"
                              style={{ padding: '6px 10px', fontSize: 12 }}
                              disabled={saveState === 'saving'}
                              onClick={() => {
                                setSavedKeys((prev) => ({ ...prev, [pdfKey]: 'saving' }));
                                Promise.resolve(onSavePaper(paper))
                                  .then(() => setSavedKeys((prev) => ({ ...prev, [pdfKey]: 'saved' })))
                                  .catch(() => setSavedKeys((prev) => {
                                    const next = { ...prev };
                                    delete next[pdfKey];
                                    return next;
                                  }));
                              }}
                            >
                              {saveState === 'saved' ? <Check size={13} /> : <Bookmark size={13} />}
                              {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : 'Save to library'}
                            </button>
                          )}
                          {downloadable && onDownloadPdf && (
                            <button
                              type="button"
                              className="button primary"
                              style={{ padding: '6px 10px', fontSize: 12 }}
                              disabled={downloadingPdfKey === pdfKey}
                              onClick={() => void onDownloadPdf(paper)}
                            >
                              <Download size={13} />
                              {downloadingPdfKey === pdfKey ? 'Downloading…' : 'Download PDF'}
                            </button>
                          )}
                        </>
                      );
                    })()}
                    {paper.DOI && (
                      <a className="scholar-doi-link" href={`https://doi.org/${paper.DOI}`} target="_blank" rel="noopener noreferrer" title="Open DOI">
                        <ExternalLink size={12} /> DOI
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="scholar-pagination">
              <button
                type="button"
                className="scholar-page-btn"
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
              >
                <ChevronLeft size={15} /> Previous
              </button>
              <span className="scholar-page-info">
                Page {currentPage} of {totalPages.toLocaleString()}
              </span>
              <button
                type="button"
                className="scholar-page-btn"
                disabled={currentPage >= totalPages}
                onClick={() => goToPage(currentPage + 1)}
              >
                Next <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
      )}

      <div className="google-scholar-info"><BookOpen size={16} aria-hidden="true" /><p>Results are from OpenAlex, an open scholarly database with millions of papers. You can also <a href={scholarUrl || 'https://scholar.google.com'} target="_blank" rel="noopener noreferrer">search Google Scholar directly</a> for additional coverage.</p></div>
      <span className="google-scholar-safe-note"><Check size={13} /> In-app results powered by OpenAlex open API — no scraping, no API key required.</span>
    </section>
  );
}
