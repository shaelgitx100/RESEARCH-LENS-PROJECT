import { useEffect, useRef, useState } from 'react';
import { Bell, Bookmark, Check, Clock3, Download, RefreshCw, Sparkles, Volume2 } from 'lucide-react';
import { savePaperToLibrary } from '../services/paperLibraryService';

export type RecentPaper = {
  title: string;
  authors: string[];
  abstract?: string;
  publicationDate?: string;
  publicationYear?: number;
  venue?: string;
  paperType?: string;
  DOI?: string;
  source: string;
  externalId: string;
  publicationUrl?: string;
  pdfUrl?: string;
  pdfDownloadable?: boolean;
  openAccess?: boolean;
  keywords?: string[];
  citationCount?: number | null;
  referenceCount?: number | null;
  referencedWorks?: string[];
};
type Feed = {
  results: RecentPaper[];
  page?: number;
  hasMore?: boolean;
  fromDate: string;
  toDate: string;
  fetchedAt: string;
  sources: string[];
  notes: string[];
};
type AlertPreferences = { sound: boolean; notifications: boolean };
const refreshInterval = 5 * 60 * 1000;

function paperKey(paper: RecentPaper) {
  return paper.DOI?.toLowerCase().replace(/^https?:\/\/doi\.org\//, '')
    || paper.externalId?.toLowerCase()
    || `${paper.title.toLowerCase()}-${paper.publicationDate || ''}`;
}

function playAlert(context: AudioContext) {
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = 880;
  volume.gain.setValueAtTime(0.0001, context.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.02);
  volume.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.2);
  oscillator.connect(volume);
  volume.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.21);
}

export default function RecentReleases({
  active, userId, headers, projectId, focusPaper, onNewPapers, onSaved, onFocused, onDownloadPdf, isPdfDownloadable, downloadingPdfKey = '',
}: {
  active: boolean;
  userId: string;
  headers: Record<string, string>;
  projectId?: string;
  focusPaper: RecentPaper | null;
  onNewPapers: (papers: RecentPaper[]) => void;
  onSaved: () => void;
  onFocused: () => void;
  onDownloadPdf?: (paper: RecentPaper) => Promise<void> | void;
  isPdfDownloadable?: (paper: RecentPaper) => boolean;
  downloadingPdfKey?: string;
}) {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [days, setDays] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState('');
  const [alertError, setAlertError] = useState('');
  const [saveStates, setSaveStates] = useState<Record<string, 'saving' | 'saved' | 'alreadySaved'>>({});
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({});
  const [highlightedPaperKey, setHighlightedPaperKey] = useState('');
  const [pinnedPaper, setPinnedPaper] = useState<RecentPaper | null>(null);
  const [preferences, setPreferences] = useState<AlertPreferences>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(`researchlens-paper-alerts-${userId}`) || '{}');
      return { sound: saved.sound === true, notifications: saved.notifications === true };
    } catch {
      return { sound: false, notifications: false };
    }
  });
  const seenRef = useRef<Set<string> | null>(null);
  const preferencesRef = useRef(preferences);
  const onNewPapersRef = useRef(onNewPapers);
  const onSavedRef = useRef(onSaved);
  const onFocusedRef = useRef(onFocused);
  const paperCardRefs = useRef(new Map<string, HTMLElement>());
  const audioContextRef = useRef<AudioContext | null>(null);
  onNewPapersRef.current = onNewPapers;
  onSavedRef.current = onSaved;
  onFocusedRef.current = onFocused;

  const prepareAudio = async () => {
    const context = audioContextRef.current || new AudioContext();
    audioContextRef.current = context;
    if (context.state === 'suspended') await context.resume();
    return context;
  };
  const loadMoreRecentPapers = async () => {
    if (loading || loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    setError('');
    try {
      const response = await fetch(`/api/papers/recent?days=${days}&perPage=20&page=${nextPage}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Could not load more recent papers (${response.status}).`);
      const incoming = Array.isArray(data.results) ? (data.results as RecentPaper[]) : [];
      if (!incoming.length) {
        setHasMore(false);
        return;
      }
      setFeed((current) => {
        if (!current) return data as Feed;
        const existingKeys = new Set(current.results.map(paperKey));
        const fresh = incoming.filter((item) => {
          const k = paperKey(item);
          if (existingKeys.has(k)) return false;
          existingKeys.add(k);
          return true;
        });
        return {
          ...current,
          results: [...current.results, ...fresh],
          fetchedAt: data.fetchedAt || current.fetchedAt,
        };
      });
      setPage(nextPage);
      setHasMore(data.hasMore !== false && nextPage < 20);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load more top recent papers.');
    } finally {
      setLoadingMore(false);
    }
  };

  const soundAlert = async () => playAlert(await prepareAudio());

  useEffect(() => {
    preferencesRef.current = preferences;
  }, [preferences]);

  useEffect(() => () => {
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      void audioContextRef.current.close();
    }
  }, []);

  useEffect(() => {
    if (!active || !focusPaper) return;
    const key = paperKey(focusPaper);
    const card = paperCardRefs.current.get(key);
    if (!card) return;
    setPinnedPaper(focusPaper);
    setHighlightedPaperKey(key);
    card.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'center',
    });
    onFocusedRef.current();
  }, [active, focusPaper]);

  useEffect(() => {
    if (!highlightedPaperKey) return;
    const timer = window.setTimeout(() => setHighlightedPaperKey(''), 4000);
    return () => window.clearTimeout(timer);
  }, [highlightedPaperKey]);

  useEffect(() => {
    seenRef.current = null;
    setFeed(null);
    setLoading(true);
    setError('');
    let disposed = false;
    let busy = false;
    const controllers = new Set<AbortController>();
    const fetchFeed = async () => {
      if (busy) return;
      busy = true;
      const controller = new AbortController();
      controllers.add(controller);
      try {
        const response = await fetch(`/api/papers/recent?days=${days}&perPage=20`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || `Recent papers could not be loaded (${response.status}).`);
        if (disposed) return;
        const nextFeed = data as Feed;
        const currentKeys = new Set(nextFeed.results.map(paperKey));
        if (seenRef.current) {
          const newlySeen = nextFeed.results.filter((paper) => !seenRef.current?.has(paperKey(paper)));
          if (newlySeen.length) {
            onNewPapersRef.current(newlySeen);
            if (preferencesRef.current.sound) {
              void soundAlert().catch(() => setAlertError('Sound could not play. Use Test sound after checking your device volume.'));
            }
            if (preferencesRef.current.notifications && 'Notification' in window && Notification.permission === 'granted') {
              try {
                newlySeen.slice(0, 3).forEach((paper) => {
                  new Notification('New research paper', { body: paper.title, tag: paperKey(paper) });
                });
              } catch {
                setAlertError('A browser notification could not be displayed.');
              }
            }
          }
        } else if (nextFeed.results.length) {
          // Sync initial feed results into the Notifications list (recordNewPaperReleases deduplicates).
          onNewPapersRef.current(nextFeed.results);
        }
        seenRef.current = currentKeys;
        setPage(1);
        setHasMore(nextFeed.hasMore !== false && nextFeed.results.length > 0);
        setFeed(nextFeed);
        setError('');
      } catch (reason) {
        if (!disposed && !(reason instanceof DOMException && reason.name === 'AbortError')) {
          setError(reason instanceof Error ? reason.message : 'Recent papers could not be loaded.');
        }
      } finally {
        controllers.delete(controller);
        busy = false;
        if (!disposed) setLoading(false);
      }
    };
    void fetchFeed();
    const timer = window.setInterval(() => void fetchFeed(), refreshInterval);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      controllers.forEach((controller) => controller.abort());
    };
  }, [days]);

  useEffect(() => {
    try {
      localStorage.setItem(`researchlens-paper-alerts-${userId}`, JSON.stringify(preferences));
    } catch {
      setAlertError('Alert preferences could not be saved in this browser.');
    }
  }, [preferences, userId]);

  const enableNotifications = async (enabled: boolean) => {
    setAlertError('');
    if (!enabled) {
      setPreferences((current) => ({ ...current, notifications: false }));
      return;
    }
    if (!('Notification' in window)) {
      setAlertError('This browser does not support desktop notifications.');
      return;
    }
    try {
      const permission = Notification.permission === 'default'
        ? await Notification.requestPermission()
        : Notification.permission;
      if (permission !== 'granted') {
        setAlertError('Browser notifications are blocked. Allow them in your browser settings to enable paper alerts.');
        return;
      }
      setPreferences((current) => ({ ...current, notifications: true }));
    } catch {
      setAlertError('Browser notification permission could not be requested.');
    }
  };

  const savePaper = async (paper: RecentPaper) => {
    const key = paperKey(paper);
    if (saveStates[key] === 'saving' || saveStates[key] === 'saved' || saveStates[key] === 'alreadySaved') return;
    setSaveStates((current) => ({ ...current, [key]: 'saving' }));
    setSaveErrors((current) => ({ ...current, [key]: '' }));
    try {
      const data = await savePaperToLibrary(paper, {
        headers,
        defaultSource: paper.source,
        projectId,
      });
      setSaveStates((current) => ({ ...current, [key]: data.alreadySaved ? 'alreadySaved' : 'saved' }));
      onSavedRef.current();
    } catch (reason) {
      setSaveStates((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
      setSaveErrors((current) => ({
        ...current,
        [key]: reason instanceof Error ? reason.message : 'Could not save this paper.',
      }));
    }
  };
  const visiblePapers = feed?.results || [];
  const targetPaper = focusPaper || pinnedPaper;
  const focusIsInFeed = targetPaper && visiblePapers.some((paper) => paperKey(paper) === paperKey(targetPaper));
  const displayPapers = targetPaper && !focusIsInFeed ? [targetPaper, ...visiblePapers] : visiblePapers;

  return (
    <section className="recent-releases">
      {active && <>
        <div className="panel recent-alert-settings">
          <div className="recent-feed-settings">
            <label className="form-label">Publication window
              <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
                <option value={1}>Today (UTC)</option>
                <option value={7}>Last 7 days</option>
              </select>
            </label>
            <div className="recent-alert-controls">
              <label className="account-toggle"><span><Volume2 size={16}/> Sound alerts</span>
                <input type="checkbox" checked={preferences.sound} onChange={(event) => {
                  setPreferences((current) => ({ ...current, sound: event.target.checked }));
                  if (event.target.checked) void prepareAudio().catch(() => setAlertError('Sound could not be enabled in this browser.'));
                }}/>
              </label>
              <button type="button" className="button secondary" onClick={() => void soundAlert().then(() => setAlertError('')).catch(() => setAlertError('Sound could not play. Check your device volume and browser audio settings.'))}>Test sound</button>
              <label className="account-toggle"><span><Bell size={16}/> Browser notifications</span>
                <input type="checkbox" checked={preferences.notifications} onChange={(event) => void enableNotifications(event.target.checked)}/>
              </label>
            </div>
          </div>
          <p className="recent-feed-note"><Clock3 size={14}/> Refreshes every 5 minutes while ResearchLens is open. Browser alerts require permission; the first refresh sets a baseline and does not alert for existing results.</p>
        </div>
        {alertError && <div className="alert" role="status">{alertError}</div>}
        {error && <div className="alert" role="alert">{error}</div>}
        {feed?.notes.map((note) => <p className="recent-feed-note" key={note}>{note}</p>)}
        <div className="section-title">
          <h2>{loading && !feed ? 'Loading recent publications…' : `${displayPapers.length} recent publications`}</h2>
          {feed && <span>{feed.sources.join(' + ')} · Updated {new Date(feed.fetchedAt).toLocaleTimeString()}</span>}
        </div>
        {displayPapers.length ? <div className="result-list">{displayPapers.map((paper) => {
          const key = paperKey(paper);
          const pdfKey = String(paper.externalId || paper.DOI || paper.title);
          const downloadable = isPdfDownloadable
            ? isPdfDownloadable(paper)
            : (typeof paper.pdfDownloadable === 'boolean' ? paper.pdfDownloadable : Boolean(paper.pdfUrl));
          const isFromAlertHistory = !!targetPaper && key === paperKey(targetPaper) && !focusIsInFeed;
          return (
          <article ref={(element) => { if (element) paperCardRefs.current.set(key, element); else paperCardRefs.current.delete(key); }} className={`panel result-card ${highlightedPaperKey === key ? 'notification-target' : ''}`} key={key}>
            <div className="result-main">
              <div className="result-meta-row">
                <div className="result-meta">{paper.source === 'openalex' ? 'OpenAlex' : paper.source === 'crossref' ? 'Crossref' : paper.source} <span>·</span> {paper.publicationDate || paper.publicationYear || 'Date unavailable'} <span>·</span> {paper.venue || 'Venue unavailable'}</div>
                <span className={'pdf-status-badge ' + (downloadable ? 'is-available' : 'is-unavailable')}><i className="pdf-status-dot" aria-hidden="true"/>{downloadable ? 'Download available' : 'Not available for download'}</span>
              </div>
              <h3>{paper.title}</h3>
              {isFromAlertHistory && <span className="release-history-badge">Opened from notification history</span>}
              <p>{paper.authors?.join(', ') || 'Authors unavailable'}</p>
              <div className="result-abstract">{paper.abstract || 'Abstract not available from this source.'}</div>
              {paper.DOI && <div className="result-meta">DOI {paper.DOI}</div>}
            </div>
            <div className="result-actions">
              <button type="button" className="button secondary" onClick={() => void savePaper(paper)} disabled={!!saveStates[paperKey(paper)]}>
                {saveStates[paperKey(paper)] === 'saved' ? <Check size={14}/> : <Bookmark size={14}/>}
                {saveStates[paperKey(paper)] === 'saving' ? 'Saving…' : saveStates[paperKey(paper)] === 'saved' ? 'Saved to library' : saveStates[paperKey(paper)] === 'alreadySaved' ? 'Already in library' : 'Save to library'}
              </button>
              {downloadable && onDownloadPdf && (
                <button type="button" className="button secondary" disabled={downloadingPdfKey === pdfKey} onClick={() => void onDownloadPdf(paper)}>
                  <Download size={14}/> {downloadingPdfKey === pdfKey ? 'Downloading…' : 'Download PDF'}
                </button>
              )}
              {paper.publicationUrl && <a href={paper.publicationUrl} target="_blank" rel="noreferrer">View source <span aria-hidden="true">↗</span></a>}
              {saveErrors[paperKey(paper)] && <div className="alert recent-save-error" role="alert">{saveErrors[paperKey(paper)]}</div>}
            </div>
          </article>
        );})}</div> : !loading && <div className="empty-state"><h3>No records in this publication window</h3><p>Try the last 7 days. Scholarly indexes may take time to add newly published work.</p></div>}
        {displayPapers.length > 0 && hasMore && (
          <div className="discovery-load-more-wrap" style={{ marginTop: 22 }}>
            <span className="discovery-load-more-meta">
              Showing {displayPapers.length.toLocaleString()} top recent papers
            </span>
            <button
              type="button"
              className={`discovery-refresh-btn${loadingMore ? ' is-loading' : ''}`}
              onClick={() => void loadMoreRecentPapers()}
              disabled={loadingMore}
            >
              <span className="discovery-refresh-aura" aria-hidden="true" />
              <span className="discovery-refresh-inner">
                <span className="discovery-refresh-icon-wrap" aria-hidden="true">
                  <RefreshCw size={16} />
                </span>
                <span className="discovery-refresh-label">
                  {loadingMore ? 'Finding more top papers…' : 'Generate More Top Papers'}
                </span>
                <Sparkles size={14} className="discovery-refresh-spark" aria-hidden="true" />
              </span>
            </button>
          </div>
        )}
      </>}
    </section>
  );
}
