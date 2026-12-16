import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  FileText,
  MessageSquare,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { SendMessageButton } from './ui/SendMessageButton';
import { DeleteMessageButton } from './ui/DeleteMessageButton';
import './support-center.css';

export interface SupportAttachmentItem {
  filename: string;
  mimeType: string;
  size: number;
  dataUrl: string;
}

export interface SupportMessageItem {
  _id?: string;
  senderId: string;
  senderRole: 'user' | 'admin';
  senderName: string;
  message: string;
  attachments?: SupportAttachmentItem[];
  createdAt: string;
  readAt?: string | null;
}

export interface SupportConversationItem {
  id: string;
  _id?: string;
  subject: string;
  category: string;
  priority: 'Normal' | 'High' | 'Urgent';
  status: 'New' | 'In Progress' | 'Awaiting User' | 'Resolved' | 'Closed';
  messages: SupportMessageItem[];
  isReadByAdmin: boolean;
  isReadByUser: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
}

const CATEGORIES = [
  'General Inquiry',
  'Technical Issue',
  'Bug Report',
  'Complaint',
  'Feature Request',
  'Account & Security',
  'Other',
] as const;

const PRIORITIES = ['Normal', 'High', 'Urgent'] as const;
const FILTER_TABS = ['All Messages', 'Open', 'In Progress', 'Awaiting User', 'Resolved', 'Closed'] as const;

export function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function statusClass(status: string): string {
  return `status-${status.toLowerCase().replace(/\s+/g, '-')}`;
}

export default function SupportCenter({
  headers,
  onUnreadChange,
  onNotify,
}: {
  headers: Record<string, string>;
  onUnreadChange?: (count: number) => void;
  onNotify?: (msg: string) => void;
}) {
  const [conversations, setConversations] = useState<SupportConversationItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeConv, setActiveConv] = useState<SupportConversationItem | null>(null);
  const [statusFilter, setStatusFilter] = useState<(typeof FILTER_TABS)[number]>('All Messages');
  const [search, setSearch] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingConv, setLoadingConv] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Composer state
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('General Inquiry');
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>('Normal');
  const [messageText, setMessageText] = useState('');
  const [composerFiles, setComposerFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [sendAnimationComplete, setSendAnimationComplete] = useState(false);
  const [sendButtonSent, setSendButtonSent] = useState(false);
  const sendAnimationStartedAt = useRef<number | null>(null);

  useEffect(() => {
    if (!submitting) {
      setSendAnimationComplete(false);
      return;
    }
    setSendAnimationComplete(false);
    const timeout = window.setTimeout(() => setSendAnimationComplete(true), 800);
    return () => window.clearTimeout(timeout);
  }, [submitting]);

  useEffect(() => {
    if (!sendButtonSent) return;
    const timeout = window.setTimeout(() => setSendButtonSent(false), 2800);
    return () => window.clearTimeout(timeout);
  }, [sendButtonSent]);

  // Reply state
  const [replyText, setReplyText] = useState('');
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const [replying, setReplying] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    setLoadingList(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'All Messages') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await fetch(`/api/support/messages?${params.toString()}`, { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load your messages.');
      setConversations(data.conversations || []);
      onUnreadChange?.(data.unreadCount || 0);
    } catch (err: any) {
      setError(err.message || 'Failed to load messages.');
    } finally {
      setLoadingList(false);
    }
  }, [headers, statusFilter, search, onUnreadChange]);

  const deleteMessage = async (messageId?: string) => {
    if (!activeConv || !messageId || deletingMessageId) return;
    if (!window.confirm('Delete this message? This cannot be undone.')) return;
    setDeletingMessageId(messageId);
    setError('');
    try {
      const res = await fetch(`/api/support/messages/${activeConv.id}/${messageId}`, {
        method: 'DELETE',
        headers,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete this message.');
      setActiveConv(data.conversation);
      await loadConversations();
      onNotify?.('Message deleted');
    } catch (err: any) {
      setError(err.message || 'Could not delete this message.');
    } finally {
      setDeletingMessageId(null);
    }
  };

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const openConversation = async (id: string) => {
    setSelectedId(id);
    setLoadingConv(true);
    setError('');
    try {
      const res = await fetch(`/api/support/messages/${id}`, { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not open conversation.');
      setActiveConv(data.conversation);
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, isReadByUser: true } : c)),
      );
      void loadConversations();
    } catch (err: any) {
      setError(err.message || 'Could not load conversation.');
    } finally {
      setLoadingConv(false);
    }
  };

  const handleSubmitNew = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setSendButtonSent(false);
    sendAnimationStartedAt.current = Date.now();
    setError('');
    setSuccessMsg('');
    try {
      const form = new FormData();
      form.append('subject', subject.trim());
      form.append('category', category);
      form.append('priority', priority);
      form.append('message', messageText.trim());
      composerFiles.forEach((f) => form.append('attachments', f));

      const authHeaders = { ...headers };
      delete (authHeaders as any)['Content-Type'];

      const res = await fetch('/api/support/messages', {
        method: 'POST',
        headers: authHeaders,
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send message.');

      const animationElapsed = Date.now() - (sendAnimationStartedAt.current ?? Date.now());
      const animationDelay = Math.max(0, 800 - animationElapsed);
      if (animationDelay) await new Promise<void>((resolve) => window.setTimeout(resolve, animationDelay));

      setSubject('');
      setCategory('General Inquiry');
      setPriority('Normal');
      setMessageText('');
      setComposerFiles([]);
      setSendButtonSent(true);
      setSuccessMsg('Your private message has been sent to the ResearchLens admin team.');
      onNotify?.('Support message sent to administrator');
      await loadConversations();
      if (data.conversation?.id) {
        setSelectedId(data.conversation.id);
        setActiveConv(data.conversation);
      }
    } catch (err: any) {
      setError(err.message || 'Could not send support message.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeConv || replying || !replyText.trim()) return;
    setReplying(true);
    setError('');
    try {
      const form = new FormData();
      form.append('message', replyText.trim());
      replyFiles.forEach((f) => form.append('attachments', f));

      const authHeaders = { ...headers };
      delete (authHeaders as any)['Content-Type'];

      const res = await fetch(`/api/support/messages/${activeConv.id}/reply`, {
        method: 'POST',
        headers: authHeaders,
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send reply.');

      setReplyText('');
      setReplyFiles([]);
      setActiveConv(data.conversation);
      onNotify?.('Reply sent');
      await loadConversations();
    } catch (err: any) {
      setError(err.message || 'Could not send reply.');
    } finally {
      setReplying(false);
    }
  };

  const appendFiles = (incoming: FileList | null, target: 'composer' | 'reply') => {
    if (!incoming) return;
    const list = Array.from(incoming).slice(0, 3);
    if (target === 'composer') {
      setComposerFiles((prev) => [...prev, ...list].slice(0, 3));
    } else {
      setReplyFiles((prev) => [...prev, ...list].slice(0, 3));
    }
  };

  return (
    <div className="sup-shell">
      {error && (
        <div className="alert" role="alert">
          <ShieldAlert size={15} style={{ display: 'inline', marginRight: 6 }} />
          {error}
        </div>
      )}
      {successMsg && (
        <div className="sup-success" role="status">
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="sup-grid">
        {/* Left Column: New Message Composer + My Messages List */}
        <div style={{ display: 'grid', gap: 16 }}>
          <section className="sup-panel" aria-labelledby="sup-compose-title">
            <div className="sup-panel-head">
              <div>
                <div className="section-kicker">PRIVATE SUPPORT CENTER</div>
                <h2 id="sup-compose-title">Contact ResearchLens Admin</h2>
              </div>
            </div>

            <form className="sup-form" onSubmit={handleSubmitNew}>
              <label className="sup-field">
                Subject
                <input
                  required
                  minLength={3}
                  maxLength={180}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of your question, bug, or feedback"
                />
              </label>

              <div className="sup-form-row">
                <label className="sup-field">
                  Category
                  <select value={category} onChange={(e) => setCategory(e.target.value as any)}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="sup-field">
                  Priority
                  <select value={priority} onChange={(e) => setPriority(e.target.value as any)}>
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="sup-field">
                Detailed Message
                <textarea
                  required
                  minLength={5}
                  maxLength={5000}
                  rows={4}
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Describe the issue, question, or feedback in detail..."
                />
              </label>

              <div className="sup-attach-row">
                <label className="sup-attach-btn">
                  <Paperclip size={13} /> Attach screenshot / PDF (max 3, 2 MB each)
                  <input
                    type="file"
                    multiple
                    accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,image/png,image/jpeg,image/webp,application/pdf,text/plain"
                    onChange={(e) => {
                      appendFiles(e.target.files, 'composer');
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
                {composerFiles.map((file, idx) => (
                  <span key={`${file.name}-${idx}`} className="sup-attach-chip">
                    <FileText size={12} /> {file.name}
                    <button
                      type="button"
                      aria-label={`Remove ${file.name}`}
                      onClick={() => setComposerFiles((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>

              <SendMessageButton type="submit" disabled={submitting} submitting={submitting} animationComplete={sendAnimationComplete} sent={sendButtonSent} />
            </form>
          </section>

          <section className="sup-panel" aria-labelledby="sup-inbox-title">
            <div className="sup-panel-head">
              <div>
                <div className="section-kicker">YOUR CONVERSATIONS</div>
                <h3 id="sup-inbox-title">My Messages ({conversations.length})</h3>
              </div>
              <button type="button" className="button secondary" onClick={() => void loadConversations()} disabled={loadingList}>
                <RefreshCw size={13} className={`sup-refresh-icon${loadingList ? ' is-spinning' : ''}`} />
                {loadingList ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>

            <div className="sup-search-box">
              <Search size={14} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search your messages by subject or text..."
                aria-label="Search your support messages"
              />
            </div>

            <div className="sup-filters" role="tablist" aria-label="Filter support messages">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === tab}
                  className={`sup-filter-btn${statusFilter === tab ? ' is-active' : ''}`}
                  onClick={() => setStatusFilter(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>

            {loadingList ? (
              <p style={{ fontSize: 12, color: 'var(--muted)' }}>Loading your conversations…</p>
            ) : conversations.length === 0 ? (
              <div className="empty-state" style={{ padding: '26px 16px' }}>
                <MessageSquare size={22} />
                <p style={{ margin: '8px 0 0' }}>No private messages found for this filter.</p>
              </div>
            ) : (
              <div className="sup-thread-list">
                {conversations.map((conv) => {
                  const lastMsg = conv.messages[conv.messages.length - 1];
                  const isSelected = selectedId === conv.id;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      className={`sup-thread-card${isSelected ? ' is-selected' : ''}${!conv.isReadByUser ? ' is-unread' : ''}`}
                      onClick={() => void openConversation(conv.id)}
                    >
                      <div className="sup-thread-top">
                        <strong>
                          {!conv.isReadByUser && <span className="sup-unread-dot" aria-label="Unread reply" />}
                          {conv.subject}
                        </strong>
                        <span className={`sup-badge ${statusClass(conv.status)}`}>{conv.status}</span>
                      </div>
                      <p className="sup-thread-preview">
                        {lastMsg ? `${lastMsg.senderRole === 'admin' ? 'Admin: ' : 'You: '}${lastMsg.message}` : ''}
                      </p>
                      <div className="sup-thread-meta">
                        <span className="sup-badge">{conv.category}</span>
                        <span className={`sup-badge prio-${conv.priority.toLowerCase()}`}>{conv.priority}</span>
                        <span style={{ marginLeft: 'auto' }}>{formatRelativeTime(conv.updatedAt)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Private Conversation Thread */}
        <section className="sup-panel" aria-labelledby="sup-conv-title">
          <div className="sup-panel-head">
            <div>
              <div className="section-kicker">PRIVATE CONVERSATION</div>
              <h2 id="sup-conv-title">{activeConv ? activeConv.subject : 'Select a message thread'}</h2>
            </div>
            {activeConv && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <span className={`sup-badge ${statusClass(activeConv.status)}`}>{activeConv.status}</span>
                <span className={`sup-badge prio-${activeConv.priority.toLowerCase()}`}>{activeConv.priority}</span>
              </div>
            )}
          </div>

          {loadingConv ? (
            <p style={{ fontSize: 12, color: 'var(--muted)' }}>Loading conversation history…</p>
          ) : !activeConv ? (
            <div className="empty-state" style={{ padding: '48px 20px' }}>
              <MessageSquare size={26} />
              <h3>Private Admin Support</h3>
              <p>Select a conversation on the left or send a new message to communicate privately with ResearchLens administrators.</p>
            </div>
          ) : (
            <>
              <div className="sup-thread-meta" style={{ fontSize: 11 }}>
                <span>Category: <strong>{activeConv.category}</strong></span>
                <span>·</span>
                <span>Submitted {new Date(activeConv.createdAt).toLocaleString()}</span>
                <span>·</span>
                <span>Updated {formatRelativeTime(activeConv.updatedAt)}</span>
              </div>

              <div className="sup-chat-stream" aria-live="polite">
                {activeConv.messages.map((msg, idx) => (
                  <article key={msg._id || idx} className={`sup-bubble ${msg.senderRole === 'admin' ? 'is-admin' : 'is-user'}`}>
                    <div className="sup-bubble-head">
                      <strong>{msg.senderRole === 'admin' ? `${msg.senderName} · Admin` : 'You'}</strong>
                      <div className="sup-message-actions">
                        <span>
                          {new Date(msg.createdAt).toLocaleString()}
                          {msg.senderRole === 'user' && (msg.readAt ? ' · Read' : ' · Sent')}
                        </span>
                        {msg.senderRole === 'user' && msg._id && (
                          <DeleteMessageButton
                            label="Delete your message"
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
                          <a
                            key={aIdx}
                            href={att.dataUrl}
                            download={att.filename}
                            className="sup-attachment-link"
                          >
                            <Paperclip size={11} /> {att.filename}
                          </a>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>

              <form className="sup-form" onSubmit={handleSendReply}>
                <label className="sup-field">
                  Reply to Administrator
                  <textarea
                    required
                    rows={3}
                    maxLength={5000}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a reply..."
                  />
                </label>

                <div className="sup-attach-row">
                  <label className="sup-attach-btn">
                    <Paperclip size={13} /> Attach file
                    <input
                      type="file"
                      multiple
                      accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,image/png,image/jpeg,image/webp,application/pdf,text/plain"
                      onChange={(e) => {
                        appendFiles(e.target.files, 'reply');
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>
                  {replyFiles.map((file, idx) => (
                    <span key={`${file.name}-${idx}`} className="sup-attach-chip">
                      <FileText size={12} /> {file.name}
                      <button
                        type="button"
                        aria-label={`Remove ${file.name}`}
                        onClick={() => setReplyFiles((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                  <button type="submit" className="button primary" style={{ marginLeft: 'auto' }} disabled={replying || !replyText.trim()}>
                    <Send size={14} /> {replying ? 'Sending…' : 'Send Reply'}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
