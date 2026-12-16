import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import {
  BellRing,
  Lock,
  MessageSquare,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { formatRelativeTime, type SupportConversationItem } from './SupportCenter';
import { DeleteMessageButton } from './ui/DeleteMessageButton';

interface AdminSupportStats {
  total: number;
  newCount: number;
  unread: number;
  inProgress: number;
  urgent: number;
  resolved: number;
}

interface AdminSupportConversation extends SupportConversationItem {
  userId: string;
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
  internalNotes?: Array<{
    _id?: string;
    authorId: string;
    authorName: string;
    note: string;
    createdAt: string;
  }>;
}

const CATEGORIES = [
  'All Categories',
  'General Inquiry',
  'Technical Issue',
  'Bug Report',
  'Complaint',
  'Feature Request',
  'Account & Security',
  'Other',
] as const;

const PRIORITIES = ['All Priorities', 'Normal', 'High', 'Urgent'] as const;
const STATUSES = ['All Statuses', 'New', 'In Progress', 'Awaiting User', 'Resolved', 'Closed'] as const;

export default function AdminSupportSection({
  headers,
  onUnreadCountChange,
}: {
  headers: Record<string, string>;
  onUnreadCountChange?: (count: number) => void;
}) {
  const [stats, setStats] = useState<AdminSupportStats>({
    total: 0,
    newCount: 0,
    unread: 0,
    inProgress: 0,
    urgent: 0,
    resolved: 0,
  });
  const [conversations, setConversations] = useState<AdminSupportConversation[]>([]);
  const [activeConv, setActiveConv] = useState<AdminSupportConversation | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All Categories');
  const [priority, setPriority] = useState<string>('All Priorities');
  const [status, setStatus] = useState<string>('All Statuses');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingConv, setLoadingConv] = useState(false);
  const [error, setError] = useState('');

  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [updatingMeta, setUpdatingMeta] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '12',
        sort,
      });
      if (search.trim()) params.set('search', search.trim());
      if (category !== 'All Categories') params.set('category', category);
      if (priority !== 'All Priorities') params.set('priority', priority);
      if (status !== 'All Statuses') params.set('status', status);

      const res = await fetch(`/api/admin/support/messages?${params.toString()}`, { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load support inbox.');

      setConversations(data.conversations || []);
      setTotalPages(data.pagination?.totalPages || 1);
      if (data.statistics) {
        setStats(data.statistics);
        onUnreadCountChange?.(data.statistics.unread || 0);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load support inbox.');
    } finally {
      setLoading(false);
    }
  }, [headers, page, sort, search, category, priority, status, onUnreadCountChange]);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) void loadInbox();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [loadInbox]);

  const openConversation = async (id: string) => {
    setLoadingConv(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/support/messages/${id}`, { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load conversation.');
      setActiveConv(data.conversation);
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, isReadByAdmin: true } : c)),
      );
      void loadInbox();
    } catch (err: any) {
      setError(err.message || 'Could not load conversation.');
    } finally {
      setLoadingConv(false);
    }
  };

  const deleteMessage = async (messageId?: string) => {
    if (!activeConv || !messageId || deletingMessageId) return;
    if (!window.confirm('Delete this message? This cannot be undone.')) return;
    setDeletingMessageId(messageId);
    setError('');
    try {
      const res = await fetch(`/api/admin/support/messages/${activeConv.id}/${messageId}`, {
        method: 'DELETE',
        headers,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete this message.');
      setActiveConv(data.conversation);
      await loadInbox();
    } catch (err: any) {
      setError(err.message || 'Could not delete this message.');
    } finally {
      setDeletingMessageId(null);
    }
  };

  const sendAdminReply = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeConv || sendingReply || !replyText.trim()) return;
    setSendingReply(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/support/messages/${activeConv.id}/reply`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: replyText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send reply.');
      setReplyText('');
      setActiveConv(data.conversation);
      void loadInbox();
    } catch (err: any) {
      setError(err.message || 'Failed to send reply.');
    } finally {
      setSendingReply(false);
    }
  };

  const addInternalNote = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeConv || savingNote || !noteText.trim()) return;
    setSavingNote(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/support/messages/${activeConv.id}/notes`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: noteText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save internal note.');
      setNoteText('');
      setActiveConv(data.conversation);
    } catch (err: any) {
      setError(err.message || 'Failed to save internal note.');
    } finally {
      setSavingNote(false);
    }
  };

  const updateField = async (field: 'status' | 'priority', value: string) => {
    if (!activeConv || updatingMeta) return;
    setUpdatingMeta(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/support/messages/${activeConv.id}/${field}`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Failed to update ${field}.`);
      setActiveConv(data.conversation);
      void loadInbox();
    } catch (err: any) {
      setError(err.message || `Failed to update ${field}.`);
    } finally {
      setUpdatingMeta(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {stats.unread > 0 && (
        <div
          className="adm-panel"
          style={{
            borderColor: 'rgba(0, 255, 157, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '12px 16px',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#00ff9d', fontSize: 12.5, fontWeight: 600 }}>
            <BellRing size={15} /> You have {stats.unread} unread user support {stats.unread === 1 ? 'message' : 'messages'}.
          </span>
          <button type="button" className="button secondary" onClick={() => void loadInbox()} disabled={loading}>
            <RefreshCw size={13} className={`adm-support-refresh-icon${loading ? ' is-spinning' : ''}`} />
            {loading ? 'Refreshing…' : 'Refresh Inbox'}
          </button>
        </div>
      )}

      {error && (
        <div className="alert" role="alert">
          <ShieldAlert size={14} style={{ display: 'inline', marginRight: 6 }} />
          {error}
        </div>
      )}

      {/* Swiss Modernist Admin Message Overview */}
      <div className="adm-swiss-kpi-grid" role="group" aria-label="Support message overview metrics">
        {[
          {
            idx: '01',
            label: 'Total Messages',
            sub: 'All threads',
            value: stats.total,
            accent: '#94a3b8',
            active: false,
            alert: false,
            onClick: () => {
              setStatus('All Statuses');
              setPriority('All Priorities');
              setPage(1);
            },
          },
          {
            idx: '02',
            label: 'New Messages',
            sub: 'Awaiting triage',
            value: stats.newCount,
            accent: '#38bdf8',
            active: status === 'New',
            alert: stats.newCount > 0,
            onClick: () => {
              setStatus('New');
              setPriority('All Priorities');
              setPage(1);
            },
          },
          {
            idx: '03',
            label: 'Unread Messages',
            sub: 'Needs review',
            value: stats.unread,
            accent: '#00ff9d',
            active: false,
            alert: stats.unread > 0,
            onClick: () => void loadInbox(),
          },
          {
            idx: '04',
            label: 'In Progress',
            sub: 'Active queue',
            value: stats.inProgress,
            accent: '#a78bfa',
            active: status === 'In Progress',
            alert: false,
            onClick: () => {
              setStatus('In Progress');
              setPriority('All Priorities');
              setPage(1);
            },
          },
          {
            idx: '05',
            label: 'Urgent Messages',
            sub: 'High priority',
            value: stats.urgent,
            accent: '#f87171',
            active: priority === 'Urgent',
            alert: stats.urgent > 0,
            onClick: () => {
              setStatus('All Statuses');
              setPriority('Urgent');
              setPage(1);
            },
          },
          {
            idx: '06',
            label: 'Resolved',
            sub: 'Closed & solved',
            value: stats.resolved,
            accent: '#34d399',
            active: status === 'Resolved',
            alert: false,
            onClick: () => {
              setStatus('Resolved');
              setPriority('All Priorities');
              setPage(1);
            },
          },
        ].map((kpi) => (
          <button
            key={kpi.idx}
            type="button"
            className={`adm-swiss-kpi${kpi.active ? ' is-active' : ''}${kpi.alert ? ' has-alert' : ''}`}
            style={{ '--kpi-accent': kpi.accent } as CSSProperties}
            onClick={kpi.onClick}
          >
            <div className="adm-swiss-kpi-top">
              <span className="adm-swiss-kpi-index">{kpi.idx}</span>
              <span className="adm-swiss-kpi-dot" aria-hidden="true" />
            </div>
            <div className="adm-swiss-kpi-num">{kpi.value}</div>
            <div className="adm-swiss-kpi-foot">
              <span className="adm-swiss-kpi-label">{kpi.label}</span>
              <span className="adm-swiss-kpi-sub">{kpi.sub}</span>
            </div>
          </button>
        ))}
      </div>

      <div className="sup-grid">
        {/* Left: Searchable, Filterable Admin Inbox */}
        <section className="adm-panel" style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              <div className="adm-kicker">PRIVATE SUPPORT INBOX</div>
              <h2 style={{ margin: '4px 0 0', fontSize: '1.05rem' }}>User Conversations</h2>
            </div>
            <button type="button" className="button secondary" onClick={() => void loadInbox()} disabled={loading} aria-label={loading ? 'Refreshing support inbox' : 'Refresh support inbox'} title="Refresh support inbox">
              <RefreshCw size={13} className={`adm-support-refresh-icon${loading ? ' is-spinning' : ''}`} />
            </button>
          </div>

          <div className="sup-search-box">
            <Search size={14} />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search subject, message, user name, or email..."
              aria-label="Search admin support inbox"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            <select
              className="account-select"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by category"
            >
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>

            <select
              className="account-select"
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by priority"
            >
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>

            <select
              className="account-select"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by status"
            >
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>

            <select
              className="account-select"
              value={sort}
              onChange={(e) => setSort(e.target.value as 'newest' | 'oldest')}
              aria-label="Sort conversations"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>

          {loading ? (
            <p style={{ fontSize: 12, color: 'var(--muted)' }}>Loading inbox…</p>
          ) : conversations.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 16px' }}>
              <MessageSquare size={22} />
              <p>No conversations match the current filters.</p>
            </div>
          ) : (
            <div className="sup-thread-list">
              {conversations.map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  className={`sup-thread-card${activeConv?.id === conv.id ? ' is-selected' : ''}${!conv.isReadByAdmin ? ' is-unread' : ''}`}
                  onClick={() => void openConversation(conv.id)}
                >
                  <div className="sup-thread-top">
                    <strong>
                      {!conv.isReadByAdmin && <span className="sup-unread-dot" aria-label="Unread by admin" />}
                      {conv.subject}
                    </strong>
                    <span className={`sup-badge status-${conv.status.toLowerCase().replace(/\s+/g, '-')}`}>
                      {conv.status}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: '#9aa8bc' }}>
                    {conv.user?.name || 'User'} · {conv.user?.email || conv.userId}
                  </div>
                  <div className="sup-thread-meta">
                    <span className="sup-badge">{conv.category}</span>
                    <span className={`sup-badge prio-${conv.priority.toLowerCase()}`}>{conv.priority}</span>
                    <span style={{ marginLeft: 'auto' }}>{formatRelativeTime(conv.updatedAt)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11 }}>
              <button type="button" className="button secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Prev
              </button>
              <span>Page {page} of {totalPages}</span>
              <button type="button" className="button secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Next
              </button>
            </div>
          )}
        </section>

        {/* Right: Admin Conversation Management */}
        <section className="adm-panel" style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
            <div>
              <div className="adm-kicker">CONVERSATION MANAGEMENT</div>
              <h2 style={{ margin: '4px 0 0', fontSize: '1.08rem' }}>
                {activeConv ? activeConv.subject : 'Select a conversation'}
              </h2>
            </div>
          </div>

          {loadingConv ? (
            <p style={{ fontSize: 12, color: 'var(--muted)' }}>Loading conversation…</p>
          ) : !activeConv ? (
            <div className="empty-state" style={{ padding: '44px 20px' }}>
              <MessageSquare size={24} />
              <p>Select a user message from the inbox to inspect details, reply, or add internal notes.</p>
            </div>
          ) : (
            <>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                  background: 'rgba(6, 12, 22, 0.55)',
                  fontSize: 11.5,
                }}
              >
                <div>
                  <strong>{activeConv.user?.name || 'User'}</strong> · {activeConv.user?.email || 'No email'}
                  <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>
                    User ID: <code>{activeConv.userId}</code> · Category: {activeConv.category}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <select
                    className="account-select"
                    value={activeConv.status}
                    disabled={updatingMeta}
                    onChange={(e) => void updateField('status', e.target.value)}
                    aria-label="Conversation status"
                  >
                    {['New', 'In Progress', 'Awaiting User', 'Resolved', 'Closed'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <select
                    className="account-select"
                    value={activeConv.priority}
                    disabled={updatingMeta}
                    onChange={(e) => void updateField('priority', e.target.value)}
                    aria-label="Conversation priority"
                  >
                    {['Normal', 'High', 'Urgent'].map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="sup-chat-stream">
                {activeConv.messages.map((msg, idx) => (
                  <article key={msg._id || idx} className={`sup-bubble ${msg.senderRole === 'admin' ? 'is-admin' : 'is-user'}`}>
                    <div className="sup-bubble-head">
                      <strong>{msg.senderRole === 'admin' ? `${msg.senderName} · Admin` : activeConv.user?.name || msg.senderName}</strong>
                      <div className="sup-message-actions">
                        <span>{new Date(msg.createdAt).toLocaleString()}</span>
                        {msg._id && (
                          <DeleteMessageButton
                            label={`Delete ${msg.senderRole === 'admin' ? 'administrator' : 'user'} message`}
                            disabled={deletingMessageId === msg._id}
                            onClick={() => void deleteMessage(msg._id)}
                          />
                        )}
                      </div>
                    </div>
                    <p className="sup-bubble-body">{msg.message}</p>
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="sup-bubble-attachments">
                        {msg.attachments.map((att, aIdx) => (
                          <a key={aIdx} href={att.dataUrl} download={att.filename} className="sup-attachment-link">
                            <Paperclip size={11} /> {att.filename}
                          </a>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>

              <form className="sup-form" onSubmit={sendAdminReply}>
                <label className="sup-field">
                  Reply to User (Visible to user)
                  <textarea
                    required
                    rows={3}
                    maxLength={5000}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write an official administrator reply..."
                  />
                </label>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="button primary" disabled={sendingReply || !replyText.trim()}>
                    <Send size={14} /> {sendingReply ? 'Sending…' : 'Send Reply'}
                  </button>
                </div>
              </form>

              {/* Internal Admin-Only Notes */}
              <div
                style={{
                  borderTop: '1px solid var(--border)',
                  paddingTop: 12,
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#fbbf24' }}>
                  <Lock size={13} /> INTERNAL ADMIN NOTES (NEVER VISIBLE TO USER)
                </div>
                {activeConv.internalNotes && activeConv.internalNotes.length > 0 && (
                  <div style={{ display: 'grid', gap: 6 }}>
                    {activeConv.internalNotes.map((n, idx) => (
                      <div
                        key={n._id || idx}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: '1px solid rgba(251, 191, 36, 0.25)',
                          background: 'rgba(251, 191, 36, 0.06)',
                          fontSize: 11.5,
                        }}
                      >
                        <div style={{ fontSize: 10, color: '#fbbf24', marginBottom: 3 }}>
                          {n.authorName} · {new Date(n.createdAt).toLocaleString()}
                        </div>
                        <div>{n.note}</div>
                      </div>
                    ))}
                  </div>
                )}
                <form onSubmit={addInternalNote} style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="account-select"
                    style={{ flex: 1 }}
                    maxLength={2000}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Add an internal admin-only note..."
                  />
                  <button type="submit" className="button secondary" disabled={savingNote || !noteText.trim()}>
                    {savingNote ? 'Saving…' : 'Add Note'}
                  </button>
                </form>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
