import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, MessageSquare, RefreshCw, Sparkles, Terminal, TrendingUp } from 'lucide-react';
import AdminSupportSection from './AdminSupportSection';
import AdminReviewsSection from './AdminReviewsSection';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import './admin-panel.css';

interface AdminAnalyticsData {
  overview: {
    totalUsers: number;
    newUsersThisMonth: number;
    activeUsers30d: number;
    totalProjects: number;
    totalPapers: number;
    totalAnalyses: number;
    totalGaps: number;
    totalQuestions: number;
    totalReports: number;
    totalSectionVisits: number;
  };
  monthlyPopularity: Array<{
    month: string;
    label: string;
    signups: number;
    visits: number;
    papers: number;
    analyses: number;
  }>;
  topSections: Array<{
    section: string;
    visits: number;
    uniqueUsers: number;
  }>;
  classifications: {
    userRoles: Array<{ role: string; count: number }>;
    paperSources: Array<{ source: string; count: number }>;
    moduleUsage: Array<{ module: string; count: number }>;
  };
  recentUsers: Array<{
    _id: string;
    name: string;
    email: string;
    role: string;
    createdAt: string;
  }>;
}

const PIE_COLORS = ['#00ff9d', '#38bdf8', '#fbbf24', '#f472b6', '#a78bfa'];

const DARK_TOOLTIP_STYLE: CSSProperties = {
  backgroundColor: 'rgba(4, 11, 18, 0.96)',
  border: '1px solid rgba(56, 189, 248, 0.4)',
  borderRadius: '8px',
  color: '#e0f7ff',
  fontFamily: '"IBM Plex Mono", ui-monospace, monospace',
  fontSize: '12px',
  boxShadow: '0 14px 34px rgba(0, 0, 0, 0.65)',
};

const DARK_TOOLTIP_ITEM_STYLE: CSSProperties = {
  color: '#e0f7ff',
  fontWeight: 600,
};

const DARK_TOOLTIP_LABEL_STYLE: CSSProperties = {
  color: '#7dd3fc',
  fontWeight: 700,
  marginBottom: '4px',
};

const DARK_BAR_CURSOR = {
  fill: 'rgba(0, 255, 157, 0.08)',
  stroke: 'rgba(56, 189, 248, 0.35)',
  strokeWidth: 1,
};

/**
 * Generates particle targets forming the exact green tilted 4-square ResearchLens logo:
 * top-left hollow, top-right solid filled, bottom-left hollow, bottom-right hollow.
 */
function buildLogoTargets(): Array<{ tx: number; ty: number; solid: boolean }> {
  const pts: Array<{ tx: number; ty: number; solid: boolean }> = [];
  const squares = [
    { cx: -32, cy: -32, filled: false },
    { cx: 32, cy: -32, filled: true },
    { cx: -32, cy: 32, filled: false },
    { cx: 32, cy: 32, filled: false },
  ];
  const half = 24;
  const angle = (-7 * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const rotate = (x: number, y: number) => ({
    tx: 105 + x * cos - y * sin,
    ty: 105 + x * sin + y * cos,
  });

  for (const sq of squares) {
    if (sq.filled) {
      for (let gx = -half + 3; gx <= half - 3; gx += 6.5) {
        for (let gy = -half + 3; gy <= half - 3; gy += 6.5) {
          pts.push({ ...rotate(sq.cx + gx, sq.cy + gy), solid: true });
        }
      }
    } else {
      const step = 5.2;
      for (let d = -half; d <= half; d += step) {
        pts.push({ ...rotate(sq.cx + d, sq.cy - half), solid: false });
        pts.push({ ...rotate(sq.cx + d, sq.cy + half), solid: false });
        if (Math.abs(d) < half) {
          pts.push({ ...rotate(sq.cx - half, sq.cy + d), solid: false });
          pts.push({ ...rotate(sq.cx + half, sq.cy + d), solid: false });
        }
      }
    }
  }
  return pts;
}

function ParticleLogoCore({ trigger }: { trigger: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = 210 * dpr;
    canvas.height = 210 * dpr;
    ctx.scale(dpr, dpr);

    const targets = buildLogoTargets();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const particles = targets.map((t, idx) => {
      const angle = (idx * 2.39996) % (Math.PI * 2);
      const radius = 82 + ((idx * 19) % 55);
      return {
        sx: 105 + Math.cos(angle) * radius,
        sy: 105 + Math.sin(angle) * radius,
        tx: t.tx,
        ty: t.ty,
        solid: t.solid,
        size: t.solid ? 3.1 : 2.3,
        phase: idx * 0.22,
      };
    });

    let raf = 0;
    const start = performance.now();
    const duration = reduced ? 1 : 1500;

    const drawFrame = (now: number) => {
      const elapsed = now - start;
      const raw = Math.min(1, elapsed / duration);
      const ease = 1 - Math.pow(1 - raw, 3);

      ctx.clearRect(0, 0, 210, 210);

      for (const p of particles) {
        const scatterJitter = raw < 1 ? Math.sin(elapsed * 0.01 + p.phase) * (1 - ease) * 7 : Math.sin(elapsed * 0.0024 + p.phase) * 0.55;
        const x = p.sx + (p.tx - p.sx) * ease + scatterJitter;
        const y = p.sy + (p.ty - p.sy) * ease + scatterJitter * 0.6;

        ctx.fillStyle = p.solid ? '#22c55e' : '#4ade80';
        ctx.shadowColor = p.solid ? 'rgba(34, 197, 94, 0.95)' : 'rgba(74, 222, 128, 0.8)';
        ctx.shadowBlur = p.solid ? 9 : 5;
        ctx.globalAlpha = 0.28 + ease * 0.72;
        ctx.beginPath();
        ctx.roundRect(x - p.size / 2, y - p.size / 2, p.size, p.size, 1);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;

      if (!reduced) raf = requestAnimationFrame(drawFrame);
    };

    raf = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(raf);
  }, [trigger]);

  return <canvas ref={canvasRef} className="adm-particle-canvas" aria-label="ResearchLens digital particle logo" />;
}

export default function AdminPanel({
  headers,
  onBack,
}: {
  headers: Record<string, string>;
  onBack: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<AdminAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [morphKey, setMorphKey] = useState(0);
  const [tab, setTab] = useState<'telemetry' | 'support' | 'reviews'>('telemetry');
  const [unreadSupport, setUnreadSupport] = useState(0);

  const loadSupportStats = async () => {
    try {
      const res = await fetch('/api/admin/support/statistics', { headers });
      if (!res.ok) return;
      const body = await res.json();
      if (body?.statistics) setUnreadSupport(body.statistics.unread || 0);
    } catch {
      // Non-blocking badge poll.
    }
  };

  const loadAnalytics = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/analytics', { headers });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || `Admin analytics failed (${res.status}).`);
      setData(body as AdminAnalyticsData);
      setMorphKey((k) => k + 1);
    } catch (err: any) {
      setError(err.message || 'Could not load administrator analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics();
    void loadSupportStats();
    const timer = window.setInterval(() => {
      if (!document.hidden) void loadSupportStats();
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !data) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>('.adm-reveal'));
    if (typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -20px 0px', threshold: 0.06 },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [data]);

  const maxSectionVisits = Math.max(1, ...(data?.topSections.map((s) => s.visits) || [1]));

  return (
    <div ref={rootRef} className="adm-shell">
      <div className="adm-grid-bg" aria-hidden="true" />
      <div className="adm-scanline" aria-hidden="true" />

      {/* Top HUD Bar */}
      <div className="adm-topbar">
        <div className="adm-title-wrap">
          <span className="adm-badge-icon">
            <Terminal size={19} />
          </span>
          <div>
            <div className="adm-kicker">
              <span className="adm-live-dot" aria-hidden="true" />
              CYBER HUD // ROOT ADMINISTRATOR TELEMETRY
            </div>
            <h2 style={{ margin: '2px 0 0', fontSize: '1.2rem' }}>ResearchLens Command Matrix</h2>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`button ${tab === 'telemetry' ? 'primary' : 'secondary'}`}
            onClick={() => setTab('telemetry')}
          >
            <Terminal size={14} /> Telemetry
          </button>
          <button
            type="button"
            className={`button ${tab === 'support' ? 'primary' : 'secondary'}`}
            onClick={() => setTab('support')}
          >
            <MessageSquare size={14} /> Messages &amp; Support
            {unreadSupport > 0 && (
              <span
                style={{
                  marginLeft: 4,
                  padding: '1px 7px',
                  borderRadius: 999,
                  background: '#00ff9d',
                  color: '#03120b',
                  fontSize: 10,
                  fontWeight: 800,
                }}
              >
                {unreadSupport}
              </span>
            )}
          </button>
          <button
            type="button"
            className={`button ${tab === 'reviews' ? 'primary' : 'secondary'}`}
            onClick={() => setTab('reviews')}
          >
            <MessageSquare size={14} /> Reviews
          </button>
          {tab === 'telemetry' && (
            <>
              <button type="button" className="button secondary" onClick={() => setMorphKey((k) => k + 1)}>
                <Sparkles size={14} /> Re-assemble Logo
              </button>
              <button type="button" className="button secondary" onClick={() => void loadAnalytics()} disabled={loading}>
                <RefreshCw size={14} /> {loading ? 'Syncing…' : 'Sync'}
              </button>
            </>
          )}
          <button type="button" className="button secondary" onClick={onBack}>
            <ArrowLeft size={14} /> Exit HUD
          </button>
        </div>
      </div>

      {tab === 'support' ? (
        <AdminSupportSection headers={headers} onUnreadCountChange={setUnreadSupport} />
      ) : tab === 'reviews' ? (
        <AdminReviewsSection headers={headers} />
      ) : (
        <>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="adm-panel">Initializing cyber HUD telemetry stream…</div>
      ) : data ? (
        <>
          {/* Full Video-Matched 3-Column HUD */}
          <div className="adm-hud-matrix adm-reveal" style={{ '--adm-delay': 0 } as CSSProperties}>
            {/* LEFT HUD COLUMN: Waveform + Big KPIs + Dual Radar */}
            <div className="adm-hud-col">
              <div className="adm-panel">
                <div className="adm-kicker" style={{ marginBottom: 6 }}>SIGNAL WAVEFORM // LIVE TELEMETRY</div>
                <svg viewBox="0 0 320 42" width="100%" height="42" aria-hidden="true">
                  <path d="M 0 22 Q 40 6 80 22 T 160 22 T 240 22 T 320 22" className="adm-wave-path" />
                  <path d="M 0 22 Q 40 38 80 22 T 160 22 T 240 22 T 320 22" className="adm-wave-glow" />
                </svg>
                <div className="adm-big-kpis" style={{ marginTop: 8 }}>
                  <div>
                    <div className="adm-big-num">{data.overview.totalUsers}</div>
                    <div className="adm-big-label">Users</div>
                  </div>
                  <div>
                    <div className="adm-big-num">{data.overview.totalSectionVisits}</div>
                    <div className="adm-big-label">Visits</div>
                  </div>
                  <div>
                    <div className="adm-big-num">{data.overview.totalPapers}</div>
                    <div className="adm-big-label">Papers</div>
                  </div>
                </div>
              </div>

              <div className="adm-panel">
                <div className="adm-kicker" style={{ marginBottom: 8 }}>MOST VISITED SECTIONS</div>
                {data.topSections.length === 0 ? (
                  <p style={{ opacity: 0.75, fontSize: 12.5, margin: 0 }}>
                    Navigate across sections to populate live traffic telemetry.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {data.topSections.slice(0, 5).map((item) => (
                      <div key={item.section} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                          <strong>{item.section}</strong>
                          <span style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 11, color: '#6ee7b7' }}>
                            {item.visits} ({item.uniqueUsers}u)
                          </span>
                        </div>
                        <div className="adm-bar-track">
                          <div
                            className="adm-bar-fill"
                            style={{ width: `${Math.max(8, Math.round((item.visits / maxSectionVisits) * 100))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="adm-radar-row">
                <div className="adm-radar-box">
                  <svg viewBox="0 0 120 120" width="110" height="110" aria-hidden="true">
                    <circle cx="60" cy="60" r="48" fill="none" stroke="rgba(56,189,248,0.25)" />
                    <circle cx="60" cy="60" r="30" fill="none" stroke="rgba(56,189,248,0.18)" />
                    <path d="M 60 60 L 60 12 A 48 48 0 0 1 102 36 Z" fill="rgba(56,189,248,0.22)" className="adm-radar-sweep" />
                  </svg>
                </div>
                <div className="adm-radar-box">
                  <svg viewBox="0 0 120 120" width="110" height="110" aria-hidden="true">
                    <circle cx="60" cy="60" r="46" fill="none" stroke="rgba(0,255,157,0.25)" strokeDasharray="4 4" />
                    <line x1="12" y1="60" x2="108" y2="60" stroke="rgba(56,189,248,0.2)" />
                    <line x1="60" y1="12" x2="60" y2="108" stroke="rgba(56,189,248,0.2)" />
                    <line x1="60" y1="60" x2="96" y2="30" stroke="#00ff9d" strokeWidth="1.8" className="adm-radar-sweep" />
                  </svg>
                </div>
              </div>
            </div>

            {/* CENTER HUD CORE: Segmented Rotating Rings + Particle-Assembled Green Logo */}
            <div className="adm-center-stage">
              <div style={{ textAlign: 'center' }}>
                <div className="adm-kicker" style={{ justifyContent: 'center' }}>
                  CENTRAL INTELLIGENCE CORE // PARTICLE MATRIX
                </div>
                <div style={{ fontSize: 11.5, opacity: 0.72, marginTop: 3 }}>
                  Logo forms from scattered digital particles
                </div>
              </div>

              <div className="adm-hud-ring-wrap">
                <svg className="adm-hud-ring-svg" viewBox="0 0 290 290" aria-hidden="true">
                  <circle
                    cx="145"
                    cy="145"
                    r="134"
                    fill="none"
                    stroke="rgba(56, 189, 248, 0.35)"
                    strokeWidth="6"
                    strokeDasharray="10 6"
                    className="adm-seg-outer"
                  />
                  <circle
                    cx="145"
                    cy="145"
                    r="116"
                    fill="none"
                    stroke="rgba(0, 255, 157, 0.55)"
                    strokeWidth="4"
                    strokeDasharray="34 18 12 18"
                    className="adm-seg-inner"
                  />
                  <circle cx="145" cy="145" r="98" fill="none" stroke="rgba(56, 189, 248, 0.22)" strokeWidth="1" />
                </svg>
                <ParticleLogoCore trigger={morphKey} />
              </div>

              <div className="adm-sector-list">
                <div className="adm-sector-pill">
                  <div className="adm-kicker" style={{ justifyContent: 'center' }}>ANALYSES</div>
                  <strong style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 16 }}>{data.overview.totalAnalyses}</strong>
                </div>
                <div className="adm-sector-pill">
                  <div className="adm-kicker" style={{ justifyContent: 'center' }}>GAPS</div>
                  <strong style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 16 }}>{data.overview.totalGaps}</strong>
                </div>
                <div className="adm-sector-pill">
                  <div className="adm-kicker" style={{ justifyContent: 'center' }}>ACTIVE 30D</div>
                  <strong style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 16, color: '#00ff9d' }}>{data.overview.activeUsers30d}</strong>
                </div>
              </div>
            </div>

            {/* RIGHT HUD COLUMN: Monthly Popularity + Papers by Source + Circular Gauges */}
            <div className="adm-hud-col">
              <div className="adm-panel">
                <div className="adm-kicker">APP POPULARITY PER MONTH</div>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '4px 0 8px', fontSize: '0.95rem' }}>
                  <TrendingUp size={15} color="#00ff9d" /> Monthly Growth
                </h3>
                <div style={{ width: '100%', height: 155 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.monthlyPopularity} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(56,189,248,0.1)" />
                      <XAxis dataKey="label" tick={{ fill: '#9aa8bc', fontSize: 10 }} />
                      <YAxis tick={{ fill: '#9aa8bc', fontSize: 10 }} allowDecimals={false} />
                      <Tooltip contentStyle={DARK_TOOLTIP_STYLE} itemStyle={DARK_TOOLTIP_ITEM_STYLE} labelStyle={DARK_TOOLTIP_LABEL_STYLE} cursor={{ stroke: 'rgba(0,255,157,0.4)' }} />
                      <Area type="monotone" dataKey="visits" name="Visits" stroke="#00ff9d" fill="rgba(0,255,157,0.18)" strokeWidth={2} />
                      <Area type="monotone" dataKey="signups" name="Signups" stroke="#38bdf8" fill="rgba(56,189,248,0.16)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="adm-panel">
                <div className="adm-kicker">LITERATURE CLASSIFICATION</div>
                <h3 style={{ margin: '4px 0 8px', fontSize: '0.95rem' }}>Papers by Source</h3>
                <div style={{ width: '100%', height: 145 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.classifications.paperSources} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
                      <XAxis dataKey="source" tick={{ fill: '#9aa8bc', fontSize: 10 }} />
                      <YAxis tick={{ fill: '#9aa8bc', fontSize: 10 }} allowDecimals={false} />
                      <Tooltip contentStyle={DARK_TOOLTIP_STYLE} itemStyle={DARK_TOOLTIP_ITEM_STYLE} labelStyle={DARK_TOOLTIP_LABEL_STYLE} cursor={DARK_BAR_CURSOR} />
                      <Bar dataKey="count" name="Papers" fill="#38bdf8" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="adm-gauge-grid">
                <div className="adm-gauge-card">
                  <div className="adm-kicker" style={{ justifyContent: 'center' }}>PROJECTS</div>
                  <strong style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 16 }}>{data.overview.totalProjects}</strong>
                </div>
                <div className="adm-gauge-card">
                  <div className="adm-kicker" style={{ justifyContent: 'center' }}>QUESTIONS</div>
                  <strong style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 16 }}>{data.overview.totalQuestions}</strong>
                </div>
                <div className="adm-gauge-card">
                  <div className="adm-kicker" style={{ justifyContent: 'center' }}>REPORTS</div>
                  <strong style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 16 }}>{data.overview.totalReports}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Classifications Row */}
          <div
            className="adm-reveal"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: 14,
              '--adm-delay': 1,
            } as CSSProperties}
          >
            <section className="adm-panel">
              <div className="adm-kicker">USER CLASSIFICATION</div>
              <h3 style={{ marginTop: 4, marginBottom: 10 }}>Users by Role</h3>
              <div style={{ width: '100%', height: 210 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.classifications.userRoles}
                      dataKey="count"
                      nameKey="role"
                      cx="50%"
                      cy="50%"
                      outerRadius={70}
                      stroke="#030a10"
                      strokeWidth={2}
                      label
                    >
                      {data.classifications.userRoles.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={DARK_TOOLTIP_STYLE} itemStyle={DARK_TOOLTIP_ITEM_STYLE} labelStyle={DARK_TOOLTIP_LABEL_STYLE} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="adm-panel">
              <div className="adm-kicker">FEATURE CLASSIFICATION</div>
              <h3 style={{ marginTop: 4, marginBottom: 10 }}>Module Usage Totals</h3>
              <div style={{ width: '100%', height: 210 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.classifications.moduleUsage} layout="vertical" margin={{ top: 4, right: 12, left: 24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
                    <XAxis type="number" tick={{ fill: '#9aa8bc', fontSize: 11 }} allowDecimals={false} />
                    <YAxis type="category" dataKey="module" tick={{ fill: '#e0f7ff', fontSize: 11 }} width={100} />
                    <Tooltip contentStyle={DARK_TOOLTIP_STYLE} cursor={DARK_BAR_CURSOR} />
                    <Bar dataKey="count" name="Records" fill="#00ff9d" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Registered Users Directory */}
          <section className="adm-panel adm-reveal" style={{ '--adm-delay': 2 } as CSSProperties}>
            <div style={{ marginBottom: 12 }}>
              <div className="adm-kicker">REGISTERED ACCOUNTS</div>
              <h2 style={{ margin: '4px 0 0', fontSize: '1.08rem' }}>Signed-Up Users ({data.overview.totalUsers})</h2>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Signed Up</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentUsers.map((u) => (
                    <tr key={u._id}>
                      <td style={{ fontWeight: 600 }}>{u.name}</td>
                      <td style={{ opacity: 0.85, fontFamily: '"IBM Plex Mono", monospace', fontSize: 12 }}>{u.email}</td>
                      <td>
                        <span className="paper-tag">{u.role || 'researcher'}</span>
                      </td>
                      <td style={{ opacity: 0.75, fontFamily: '"IBM Plex Mono", monospace', fontSize: 12 }}>
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
        </>
      )}
    </div>
  );
}
