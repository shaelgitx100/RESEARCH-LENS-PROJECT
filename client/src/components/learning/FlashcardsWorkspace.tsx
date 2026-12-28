import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import './learning-bento.css';

interface FlashcardPaper {
  _id?: string;
  title: string;
  authors?: string[];
  year?: number;
  publicationYear?: number;
  venue?: string;
  abstract?: string;
  extractedText?: string;
}

interface FlashcardItem {
  id: string;
  type: string;
  prompt: string;
  answer: string;
}

type CardState = 'unseen' | 'mastered' | 'review';

interface FlashcardsWorkspaceProps {
  papers: FlashcardPaper[];
  storageScope: string;
  onOpenQuiz: () => void;
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 38 && s.length <= 320);
}

function buildCardsForPaper(paper: FlashcardPaper): FlashcardItem[] {
  const key = paper._id || paper.title;
  const year = paper.publicationYear || paper.year || 'n.d.';
  const authors = paper.authors?.length ? paper.authors.slice(0, 4).join(', ') : 'Not recorded';
  const cards: FlashcardItem[] = [
    {
      id: `${key}:meta`,
      type: 'CITATION',
      prompt: `Who authored “${paper.title}” and when was it published?`,
      answer: `${authors} (${year})${paper.venue ? ` · ${paper.venue}` : ''}.`,
    },
  ];

  const source = (paper.abstract || paper.extractedText || '').trim();
  const sentences = splitSentences(source);

  if (sentences.length > 0) {
    cards.push({
      id: `${key}:core`,
      type: 'CORE IDEA',
      prompt: `What is the central objective or focus stated in “${paper.title}”?`,
      answer: sentences[0],
    });
  }

  const methodSentence = sentences.find((s) =>
    /\b(method|approach|propose|framework|model|dataset|evaluate|experiment|algorithm|study)\b/i.test(s),
  );
  if (methodSentence && methodSentence !== sentences[0]) {
    cards.push({
      id: `${key}:method`,
      type: 'METHODOLOGY',
      prompt: 'Which methodology, model, or experimental approach does this paper describe?',
      answer: methodSentence,
    });
  }

  const findingSentence = sentences.find((s) =>
    /\b(result|finding|show|demonstrate|improve|outperform|accuracy|conclude|significant|achieve)\b/i.test(s),
  );
  if (findingSentence && findingSentence !== methodSentence && findingSentence !== sentences[0]) {
    cards.push({
      id: `${key}:finding`,
      type: 'KEY FINDING',
      prompt: 'What key result or finding does the study report?',
      answer: findingSentence,
    });
  }

  const limitSentence = sentences.find((s) =>
    /\b(limit|challenge|future|gap|remain|however|further|constraint|risk)\b/i.test(s),
  );
  if (limitSentence && !cards.some((c) => c.answer === limitSentence)) {
    cards.push({
      id: `${key}:limit`,
      type: 'LIMITATION / GAP',
      prompt: 'What limitation, challenge, or open direction is highlighted in this paper?',
      answer: limitSentence,
    });
  }

  sentences.slice(1, 5).forEach((s, idx) => {
    if (cards.length < 6 && !cards.some((c) => c.answer === s)) {
      cards.push({
        id: `${key}:takeaway-${idx}`,
        type: 'RECALL',
        prompt: `Summarize key point #${idx + 1} from this paper’s abstract/text.`,
        answer: s,
      });
    }
  });

  return cards;
}

export default function FlashcardsWorkspace({
  papers,
  storageScope,
  onOpenQuiz,
}: FlashcardsWorkspaceProps) {
  const storageKey = `researchlens-flashcards-${storageScope}`;
  const [search, setSearch] = useState('');
  const [selectedPaperId, setSelectedPaperId] = useState<string>(() => papers[0]?._id || papers[0]?.title || '');
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [shuffled, setShuffled] = useState(false);
  const [progress, setProgress] = useState<Record<string, CardState>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as Record<string, CardState>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(progress));
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey, progress]);

  const filteredPapers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return papers;
    return papers.filter((p) =>
      [p.title, ...(p.authors || []), p.venue].filter(Boolean).join(' ').toLowerCase().includes(q),
    );
  }, [papers, search]);

  const activePaper = useMemo(
    () => papers.find((p) => (p._id || p.title) === selectedPaperId) || papers[0] || null,
    [papers, selectedPaperId],
  );

  const cards = useMemo(() => {
    if (!activePaper) return [];
    const built = buildCardsForPaper(activePaper);
    if (!shuffled) return built;
    return [...built].sort((a, b) => a.id.localeCompare(b.id) * -1);
  }, [activePaper, shuffled]);

  useEffect(() => {
    setCardIndex(0);
    setFlipped(false);
  }, [selectedPaperId, shuffled]);

  const activeCard = cards[cardIndex] || null;
  const masteredInDeck = cards.filter((c) => progress[c.id] === 'mastered').length;
  const reviewInDeck = cards.filter((c) => progress[c.id] === 'review').length;
  const deckPct = cards.length ? Math.round((masteredInDeck / cards.length) * 100) : 0;

  const markCard = (state: CardState) => {
    if (!activeCard) return;
    setProgress((prev) => ({ ...prev, [activeCard.id]: state }));
    setFlipped(false);
    if (cardIndex < cards.length - 1) {
      setCardIndex((i) => i + 1);
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (!cards.length) return;
      if (event.key === ' ') {
        event.preventDefault();
        setFlipped((f) => !f);
      } else if (event.key === 'ArrowRight') {
        setFlipped(false);
        setCardIndex((i) => Math.min(cards.length - 1, i + 1));
      } else if (event.key === 'ArrowLeft') {
        setFlipped(false);
        setCardIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cards.length]);

  const resetDeck = () => {
    const ids = new Set(cards.map((c) => c.id));
    setProgress((prev) => {
      const next = { ...prev };
      ids.forEach((id) => delete next[id]);
      return next;
    });
    setCardIndex(0);
    setFlipped(false);
  };

  if (!papers.length) {
    return (
      <section className="lp-shell">
        <div className="lb-empty">
          <Bookmark size={22} />
          <strong>No saved papers yet</strong>
          <span>Save research papers into your Literature Library to generate instant active-recall flashcards.</span>
        </div>
      </section>
    );
  }

  return (
    <section className="lp-shell" aria-label="Active Recall Flashcards">
      <div className="lb-topbar">
        <div className="lb-topbar-meta">
          <span className="lb-topbar-icon"><Bookmark size={17} /></span>
          <div>
            <strong>Flashcards · Active Recall</strong>
            <small>Generated directly from your saved papers · Keys: Space flip, ← / → navigate</small>
          </div>
        </div>
        <div className="lb-topbar-actions">
          <button type="button" className="lb-btn" onClick={() => setShuffled((s) => !s)}>
            <Shuffle size={13} /> {shuffled ? 'Ordered' : 'Shuffle'}
          </button>
          <button type="button" className="lb-btn" onClick={resetDeck}>
            <RotateCcw size={13} /> Reset deck
          </button>
          <button type="button" className="lb-btn is-primary" onClick={onOpenQuiz}>
            Quiz Mode
          </button>
        </div>
      </div>

      <div className="lb-grid">
        {/* Left Rail: Paper Decks (4 cols) */}
        <article className="lb-card lb-span-4">
          <div className="lb-card-head">
            <div>
              <div className="lb-kicker">PAPER DECKS</div>
              <h3>Select Literature</h3>
            </div>
            <span className="lb-badge">{filteredPapers.length}</span>
          </div>
          <input
            type="search"
            className="fc-search"
            placeholder="Filter saved papers…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Filter flashcard paper decks"
          />
          <div className="lb-list">
            {filteredPapers.map((paper) => {
              const id = paper._id || paper.title;
              const pCards = buildCardsForPaper(paper);
              const done = pCards.filter((c) => progress[c.id] === 'mastered').length;
              const pct = pCards.length ? Math.round((done / pCards.length) * 100) : 0;
              return (
                <button
                  key={id}
                  type="button"
                  className={`fc-deck-item${(activePaper?._id || activePaper?.title) === id ? ' is-active' : ''}`}
                  onClick={() => setSelectedPaperId(id)}
                >
                  <div className="lb-row-top">
                    <span className="lb-row-title">{paper.title}</span>
                    <span className={`lb-badge ${pct === 100 ? 'is-good' : ''}`}>{pCards.length}</span>
                  </div>
                  <div className="lb-progress-track">
                    <div className="lb-progress-fill is-good" style={{ width: `${pct}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        </article>

        {/* Right Main Stage: 3D Flip Card (8 cols) */}
        <article className="lb-card lb-span-8">
          <div className="lb-card-head">
            <div>
              <div className="lb-kicker">{activeCard?.type || 'CARD'}</div>
              <h3>{activePaper?.title}</h3>
            </div>
            <span className="lb-badge">
              {cards.length ? `${cardIndex + 1} / ${cards.length}` : '0 / 0'}
            </span>
          </div>

          {activeCard && (
            <>
              <div className="fc-stage-perspective">
                <div
                  className={`fc-flipper${flipped ? ' is-flipped' : ''}`}
                  role="button"
                  tabIndex={0}
                  aria-label={flipped ? 'Show card prompt' : 'Flip card to reveal answer'}
                  onClick={() => setFlipped((f) => !f)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setFlipped((f) => !f);
                    }
                  }}
                >
                  <div className="fc-face">
                    <div className="fc-face-head">
                      <span className="lb-badge">{activeCard.type}</span>
                      <span className={`lb-badge ${progress[activeCard.id] === 'mastered' ? 'is-good' : progress[activeCard.id] === 'review' ? 'is-warn' : ''}`}>
                        {progress[activeCard.id] === 'mastered' ? 'GOT IT' : progress[activeCard.id] === 'review' ? 'REVIEW' : 'PROMPT'}
                      </span>
                    </div>
                    <div className="fc-face-body is-front">{activeCard.prompt}</div>
                    <div className="fc-face-foot">
                      <span>Click card or press Space to reveal answer</span>
                      <span>Front</span>
                    </div>
                  </div>
                  <div className="fc-face is-back">
                    <div className="fc-face-head">
                      <span className="lb-badge is-good">SOURCE-GROUNDED ANSWER</span>
                    </div>
                    <div className="fc-face-body">{activeCard.answer}</div>
                    <div className="fc-face-foot">
                      <span>Rate your recall below</span>
                      <span>Back</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="fc-controls">
                <div className="fc-controls-group">
                  <button
                    type="button"
                    className="lb-btn"
                    disabled={cardIndex === 0}
                    onClick={() => { setFlipped(false); setCardIndex((i) => Math.max(0, i - 1)); }}
                  >
                    <ChevronLeft size={14} /> Prev
                  </button>
                  <button
                    type="button"
                    className="lb-btn"
                    disabled={cardIndex >= cards.length - 1}
                    onClick={() => { setFlipped(false); setCardIndex((i) => Math.min(cards.length - 1, i + 1)); }}
                  >
                    Next <ChevronRight size={14} />
                  </button>
                </div>

                <div className="fc-controls-group">
                  <button type="button" className="lb-btn is-warn" onClick={() => markCard('review')}>
                    Review Again
                  </button>
                  <button type="button" className="lb-btn is-good" onClick={() => markCard('mastered')}>
                    <Check size={14} /> Got It
                  </button>
                </div>
              </div>
            </>
          )}
        </article>

        {/* Bottom Bento Row: 3 Telemetry Tiles */}
        <article className="lb-card lb-kpi lb-span-4">
          <div className="lb-kpi-top"><span>MASTERED</span></div>
          <div className="lb-kpi-value">{masteredInDeck}</div>
          <div className="lb-kpi-sub"><span>of {cards.length} cards in deck</span></div>
        </article>

        <article className="lb-card lb-kpi lb-span-4">
          <div className="lb-kpi-top"><span>NEEDS REVIEW</span></div>
          <div className="lb-kpi-value">{reviewInDeck}</div>
          <div className="lb-kpi-sub"><span>marked for second pass</span></div>
        </article>

        <article className="lb-card lb-kpi lb-span-4">
          <div className="lb-kpi-top"><span>DECK COMPLETION</span></div>
          <div className="lb-kpi-value">{deckPct}%</div>
          <div className="lb-progress-track">
            <div className="lb-progress-fill is-good" style={{ width: `${deckPct}%` }} />
          </div>
        </article>

        {/* Full-Width Card Queue */}
        <article className="lb-card lb-span-12">
          <div className="lb-card-head">
            <div>
              <div className="lb-kicker">DECK QUEUE</div>
              <h3>Jump to Any Card</h3>
            </div>
          </div>
          <div className="fc-queue-grid">
            {cards.map((card, idx) => (
              <button
                key={card.id}
                type="button"
                className={`fc-queue-pill${idx === cardIndex ? ' is-active' : ''}`}
                onClick={() => { setCardIndex(idx); setFlipped(false); }}
              >
                <span className={`fc-dot ${progress[card.id] === 'mastered' ? 'is-mastered' : progress[card.id] === 'review' ? 'is-review' : ''}`} />
                <span>{idx + 1}. {card.type}</span>
              </button>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
}
