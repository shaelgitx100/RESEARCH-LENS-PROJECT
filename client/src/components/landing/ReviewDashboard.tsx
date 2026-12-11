import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { LoaderCircle, MessageSquareText, Send, Sparkles, Star, X } from 'lucide-react';

type Review = { _id: string; displayName: string; rating: number; reviewText: string; createdAt: string };
type ReviewStats = { averageRating: number; totalReviews: number; distribution: { rating: number; count: number; percentage: number }[] };
const emptyStats: ReviewStats = { averageRating: 0, totalReviews: 0, distribution: Array.from({ length: 6 }, (_, index) => ({ rating: index + 1, count: 0, percentage: 0 })) };
const ratingCopy = [
  { title: 'Needs improvement', message: "We'd love to know what went wrong." },
  { title: 'Below expectations', message: 'Oh no! What could be better?' },
  { title: 'Getting better', message: "Thanks! We're still improving." },
  { title: 'Good experience', message: 'Glad you like it!' },
  { title: 'Excellent', message: 'That makes us happy!' },
  { title: 'Outstanding!', message: 'Absolutely amazing! Thank you!' },
];

export default function ReviewDashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [stats, setStats] = useState<ReviewStats>(emptyStats);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [displayName, setDisplayName] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [partyBurst, setPartyBurst] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const starRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const partyTimerRef = useRef<number | null>(null);
  const displayRating = hoveredRating || rating;

  useEffect(() => () => {
    if (partyTimerRef.current !== null) window.clearTimeout(partyTimerRef.current);
  }, []);

  const selectRating = (value: number) => {
    setRating(value);
    setHoveredRating(0);
    setError('');
    if (value === 6) {
      if (partyTimerRef.current !== null) window.clearTimeout(partyTimerRef.current);
      setPartyBurst((current) => current + 1);
      partyTimerRef.current = window.setTimeout(() => setPartyBurst(0), 1900);
    }
  };

  useEffect(() => {
    if (!open) return;
    const oldOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { onClose(); return; }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'));
      if (!focusable.length) return;
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus();
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true); setError('');
    Promise.all([
      fetch('/api/reviews').then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.error || 'Could not load community reviews.'); return body; }),
      fetch('/api/reviews/stats').then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.error || 'Could not load rating statistics.'); return body; }),
    ]).then(([reviewData, statsData]) => {
      if (!active) return;
      setReviews(Array.isArray(reviewData.reviews) ? reviewData.reviews : []);
      setStats({ ...emptyStats, ...statsData });
    }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Community feedback is temporarily unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open]);

  const submitReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rating) { setError('Choose a star rating before submitting.'); return; }
    const cleanText = reviewText.trim();
    if (!cleanText) { setError('Write a short review before submitting.'); return; }
    setSubmitting(true); setError(''); setSuccess('');
    try {
      const response = await fetch('/api/reviews', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: displayName.trim(), rating, reviewText: cleanText }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Could not submit your review.');
      setSuccess(body.message || 'Thank you for sharing your experience.');
      setDisplayName(''); setReviewText(''); setRating(0); setHoveredRating(0);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not submit your review. Please try again.'); }
    finally { setSubmitting(false); }
  };

  if (!open) return null;
  const emoji = displayRating === 2 || displayRating === 3 ? '😭' : displayRating === 4 ? '😊' : displayRating === 5 ? '😇' : displayRating === 6 ? '🤩' : '😐';
  const reactionTitle = displayRating ? ratingCopy[displayRating - 1].title : 'How would you rate ResearchLens?';
  const reactionMessage = displayRating ? ratingCopy[displayRating - 1].message : 'Your feedback helps us make research work better.';

  return createPortal(<div className="rl-review-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialogRef} className="rl-review-dialog" data-lenis-prevent role="dialog" aria-modal="true" aria-labelledby="rl-review-title" aria-describedby="rl-review-description" tabIndex={-1} onPointerMove={(event) => {
      const bounds = event.currentTarget.getBoundingClientRect();
      event.currentTarget.style.setProperty('--rl-pointer-x', `${((event.clientX - bounds.left) / bounds.width) * 100}%`);
      event.currentTarget.style.setProperty('--rl-pointer-y', `${((event.clientY - bounds.top) / bounds.height) * 100}%`);
    }}>
      <svg className="rl-review-svg-defs" aria-hidden="true"><defs>
        <linearGradient id="rl-review-star-fill-1" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f1f5f9"/><stop offset="1" stopColor="#94a3b8"/></linearGradient>
        <linearGradient id="rl-review-star-fill-2" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffe4e6"/><stop offset="1" stopColor="#fb7185"/></linearGradient>
        <linearGradient id="rl-review-star-fill-3" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ede9fe"/><stop offset="1" stopColor="#a78bfa"/></linearGradient>
        <linearGradient id="rl-review-star-fill-4" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#c7d2fe"/><stop offset="1" stopColor="#6366f1"/></linearGradient>
        <linearGradient id="rl-review-star-fill-5" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#cffafe"/><stop offset="1" stopColor="#06b6d4"/></linearGradient>
        <linearGradient id="rl-review-star-fill-6" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fef3c7"/><stop offset="1" stopColor="#f59e0b"/></linearGradient>
      </defs></svg>
      <button ref={closeButtonRef} type="button" className="rl-review-close" onClick={onClose} aria-label="Close rating dashboard"><X size={18}/></button>
      <header className="rl-review-header"><span className="rl-review-kicker"><Sparkles size={14}/> COMMUNITY FEEDBACK</span><h2 id="rl-review-title">Your voice shapes <em>ResearchLens.</em></h2><p id="rl-review-description">Share an honest rating and help us build a more useful research workspace.</p></header>

      <div className="rl-review-grid">
        <div className="rl-review-compose">
          <div className="rl-review-rating-card">
            {partyBurst > 0 && <div key={partyBurst} className="rl-review-party-burst" aria-hidden="true">{Array.from({ length: 32 }, (_, index) => <i className="rl-review-party-fleck" key={index}/>)}</div>}
            <div className="rl-review-reaction" key={emoji} aria-hidden="true">{emoji}</div>
            <div className="rl-review-rating-label"><strong>{rating ? `${rating} / 6 — ${reactionTitle}` : reactionTitle}</strong><span>{reactionMessage}</span></div>
            <div className="rl-review-stars" role="group" aria-label="Rate ResearchLens from one to six stars" onMouseLeave={() => setHoveredRating(0)} onKeyDown={(event) => {
              if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
              event.preventDefault();
              const next = Math.max(1, Math.min(6, (rating || 0) + (event.key === 'ArrowRight' ? 1 : -1)));
              selectRating(next); starRefs.current[next - 1]?.focus();
            }}>
              {Array.from({ length: 6 }, (_, index) => {
                const value = index + 1;
                const active = value <= displayRating;
                return <button ref={(node) => { starRefs.current[index] = node; }} type="button" key={value} className={'rl-review-star'+(active ? ' is-active' : '')+(rating === value ? ' is-selected' : '')} aria-label={`${value} out of 6 stars`} aria-pressed={rating === value} onMouseEnter={() => setHoveredRating(value)} onFocus={() => setHoveredRating(value)} onBlur={() => setHoveredRating(0)} onClick={() => selectRating(value)}><Star size={34} strokeWidth={1.8} fill={active ? `url(#rl-review-star-fill-${value})` : 'transparent'}/></button>;
              })}
            </div>
          </div>

          <form className="rl-review-form" onSubmit={(event) => void submitReview(event)}>
            <label>Your display name<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={80} required autoComplete="name" placeholder="How should we credit your review?"/></label>
            <label className="rl-review-text-label"><span className="rl-review-label-title">Your review</span><span className="rl-review-char-count">{reviewText.length} / 1000</span><textarea value={reviewText} onChange={(event) => setReviewText(event.target.value.slice(0, 1000))} maxLength={1000} rows={4} required placeholder="Share your experience with ResearchLens. What did you like, and what could we improve?"/></label>
            {error && <p className="rl-review-message is-error" role="alert">{error}</p>}
            {success && <p className="rl-review-message is-success" role="status">{success}</p>}
            <button type="submit" className="rl-review-submit" disabled={submitting || !rating || !displayName.trim() || !reviewText.trim()}>{submitting ? <><LoaderCircle size={16} className="rl-review-spinner"/> Sending for review…</> : <>Submit review <Send size={15}/></>}</button>
            <small className="rl-review-moderation-note">New reviews are checked before appearing publicly. A hashed network identifier helps prevent duplicate guest submissions.</small>
          </form>
        </div>

        <aside className="rl-review-community" aria-label="Community ratings and reviews">
          <div className="rl-review-average"><span>COMMUNITY RATING</span><strong>{stats.totalReviews ? stats.averageRating.toFixed(1) : '—'}<small> / 6</small></strong><div className="rl-review-average-stars" aria-hidden="true">{'★'.repeat(Math.round(stats.averageRating))}{'☆'.repeat(6 - Math.round(stats.averageRating))}</div><small>{stats.totalReviews} approved {stats.totalReviews === 1 ? 'review' : 'reviews'}</small></div>
          <div className="rl-review-distribution" aria-label="Rating distribution">{[...stats.distribution].reverse().map((item) => <div className="rl-review-dist-row" key={item.rating}><span>{item.rating} <Star size={10} fill="currentColor"/></span><div><i style={{ width: `${item.percentage}%` }}/></div><small>{item.count}</small></div>)}</div>
          <div className="rl-review-recent-heading"><strong><MessageSquareText size={15}/> Recent reviews</strong><span>APPROVED</span></div>
          <div className="rl-review-recent-list" data-lenis-prevent>{loading ? <div className="rl-review-empty"><LoaderCircle className="rl-review-spinner" size={17}/> Loading community feedback…</div> : reviews.length ? reviews.map((review) => <article className="rl-review-item" key={review._id}><div><strong>{review.displayName}</strong><span>{'★'.repeat(review.rating)}{'☆'.repeat(6 - review.rating)}</span></div><small>{new Date(review.createdAt).toLocaleDateString()}</small><p>{review.reviewText}</p></article>) : <div className="rl-review-empty">{error ? 'Community reviews could not be loaded right now.' : 'Be the first to share your experience with ResearchLens.'}</div>}</div>
        </aside>
      </div>
    </section>
  </div>, document.body);
}
