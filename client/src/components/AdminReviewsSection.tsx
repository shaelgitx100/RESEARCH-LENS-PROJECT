import { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw, Star, Trash2 } from 'lucide-react';

type Review = { _id: string; displayName: string; rating: number; reviewText: string; isApproved: boolean; createdAt: string };

export default function AdminReviewsSection({ headers }: { headers: Record<string, string> }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/admin/reviews?status=pending', { headers });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Could not load pending reviews.');
      setReviews(Array.isArray(body.reviews) ? body.reviews : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load pending reviews.'); }
    finally { setLoading(false); }
  }, [headers]);
  useEffect(() => { void load(); }, [load]);

  const moderate = async (review: Review, action: 'approve' | 'delete') => {
    if (action === 'delete' && !window.confirm('Permanently delete this submitted review?')) return;
    setBusyId(review._id); setError('');
    try {
      const response = await fetch(action === 'approve' ? `/api/admin/reviews/${review._id}/approval` : `/api/admin/reviews/${review._id}`, {
        method: action === 'approve' ? 'PATCH' : 'DELETE',
        headers: action === 'approve' ? { ...headers, 'Content-Type': 'application/json' } : headers,
        ...(action === 'approve' ? { body: JSON.stringify({ isApproved: true }) } : {}),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Could not moderate this review.');
      setReviews((current) => current.filter((item) => item._id !== review._id));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not moderate this review.'); }
    finally { setBusyId(''); }
  };

  return <section className="adm-panel" aria-labelledby="adm-reviews-title">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div><div className="adm-kicker">COMMUNITY // MODERATION QUEUE</div><h3 id="adm-reviews-title">Pending project reviews <span className="adm-big-label">{reviews.length}</span></h3></div>
      <button type="button" className="button secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/>{loading ? 'Refreshing…' : 'Refresh queue'}</button>
    </div>
    {error && <div className="alert" role="alert">{error}</div>}
    {loading ? <p className="adm-big-label">Loading moderation queue…</p> : reviews.length ? <div style={{ display: 'grid', gap: 12, marginTop: 16 }}>
      {reviews.map((review) => <article key={review._id} className="adm-panel" style={{ padding: 16, background: 'rgba(255,255,255,.025)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><strong>{review.displayName}</strong><span style={{ color: '#9bcfff' }} aria-label={`${review.rating} out of 6 stars`}>{Array.from({ length: 6 }, (_, index) => <Star key={index} size={12} fill={index < review.rating ? 'currentColor' : 'transparent'}/>)}</span></div>
        <small className="adm-big-label">Submitted {new Date(review.createdAt).toLocaleString()}</small><p style={{ color: '#d2dfef', lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{review.reviewText}</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}><button type="button" className="button primary" onClick={() => void moderate(review, 'approve')} disabled={!!busyId}><Check size={14}/>{busyId === review._id ? 'Saving…' : 'Approve'}</button><button type="button" className="button secondary" onClick={() => void moderate(review, 'delete')} disabled={!!busyId}><Trash2 size={14}/>Delete</button></div>
      </article>)}
    </div> : <div className="adm-panel" style={{ marginTop: 16, padding: 20, color: '#9aa8bc' }}>The moderation queue is clear. New submissions will appear here for review.</div>}
  </section>;
}
