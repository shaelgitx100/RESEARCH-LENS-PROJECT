import { useEffect, useState } from 'react';
import { Activity, ArrowLeft, BarChart3, Layers, RefreshCw, ShieldCheck, TrendingUp, Users } from 'lucide-react';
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

const PIE_COLORS = ['#34d399', '#668bff', '#fbbf24', '#f472b6', '#a78bfa'];

export default function AdminPanel({
  headers,
  onBack,
}: {
  headers: Record<string, string>;
  onBack: () => void;
}) {
  const [data, setData] = useState<AdminAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/analytics', { headers });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || `Admin analytics failed (${res.status}).`);
      setData(body as AdminAnalyticsData);
    } catch (err: any) {
      setError(err.message || 'Could not load administrator analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics();
  }, []);

  const maxSectionVisits = Math.max(1, ...(data?.topSections.map((s) => s.visits) || [1]));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="toolbar" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div className="toolbar-label">
          <ShieldCheck size={18} color="#34d399" />
          <strong>Administrator Intelligence Panel</strong>
          <span style={{ fontSize: 12, opacity: 0.75 }}>Owner-only telemetry &amp; platform analytics</span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="button secondary" onClick={() => void loadAnalytics()} disabled={loading}>
            <RefreshCw size={14} /> {loading ? 'Refreshing…' : 'Refresh'}
          </button>
          <button type="button" className="button secondary" onClick={onBack}>
            <ArrowLeft size={14} /> Back to Dashboard
          </button>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="panel" style={{ padding: 28 }}>
          Loading administrator analytics…
        </div>
      ) : data ? (
        <>
          {/* KPI Summary Row */}
          <div className="metrics">
            <div className="metric">
              <div className="metric-top">
                <div className="metric-icon highlight">
                  <Users size={17} />
                </div>
              </div>
              <div className="metric-value">{data.overview.totalUsers}</div>
              <div className="metric-label">Signed-up users</div>
              <div className="metric-change">+{data.overview.newUsersThisMonth} this month · {data.overview.activeUsers30d} active (30d)</div>
            </div>

            <div className="metric">
              <div className="metric-top">
                <div className="metric-icon">
                  <Activity size={17} />
                </div>
              </div>
              <div className="metric-value">{data.overview.totalSectionVisits}</div>
              <div className="metric-label">Tracked section visits</div>
              <div className="metric-change">Across {data.topSections.length} sections</div>
            </div>

            <div className="metric">
              <div className="metric-top">
                <div className="metric-icon">
                  <Layers size={17} />
                </div>
              </div>
              <div className="metric-value">{data.overview.totalPapers}</div>
              <div className="metric-label">Papers saved</div>
              <div className="metric-change">{data.overview.totalProjects} projects created</div>
            </div>

            <div className="metric">
              <div className="metric-top">
                <div className="metric-icon">
                  <BarChart3 size={17} />
                </div>
              </div>
              <div className="metric-value">{data.overview.totalAnalyses}</div>
              <div className="metric-label">AI paper analyses</div>
              <div className="metric-change">{data.overview.totalGaps} gaps · {data.overview.totalReports} reports</div>
            </div>
          </div>

          {/* Monthly Popularity & Most Visited Sections */}
          <div className="dashboard-grid">
            <section className="panel large-panel" style={{ padding: 20 }}>
              <div className="panel-head" style={{ marginBottom: 14 }}>
                <div>
                  <div className="section-kicker">APP POPULARITY PER MONTH</div>
                  <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <TrendingUp size={18} color="#34d399" /> Monthly Growth &amp; Engagement
                  </h2>
                </div>
              </div>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthlyPopularity} margin={{ top: 10, right: 14, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                    <XAxis dataKey="label" tick={{ fill: '#9aa8bc', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#9aa8bc', fontSize: 12 }} allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Area type="monotone" dataKey="visits" name="Section Visits" stroke="#34d399" fill="rgba(52,211,153,0.22)" strokeWidth={2} />
                    <Area type="monotone" dataKey="signups" name="New Signups" stroke="#668bff" fill="rgba(102,139,255,0.2)" strokeWidth={2} />
                    <Area type="monotone" dataKey="papers" name="Papers Added" stroke="#fbbf24" fill="rgba(251,191,36,0.14)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="panel" style={{ padding: 20 }}>
              <div className="panel-head" style={{ marginBottom: 14 }}>
                <div>
                  <div className="section-kicker">MOST VISITED SECTIONS</div>
                  <h2>Section Traffic Ranking</h2>
                </div>
              </div>
              {data.topSections.length === 0 ? (
                <p style={{ opacity: 0.75, fontSize: 13.5 }}>
                  Section visits will appear here as users navigate through ResearchLens.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {data.topSections.map((item) => (
                    <div key={item.section} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                        <strong>{item.section}</strong>
                        <span style={{ opacity: 0.8 }}>
                          {item.visits} visits · {item.uniqueUsers} users
                        </span>
                      </div>
                      <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${Math.max(6, Math.round((item.visits / maxSectionVisits) * 100))}%`,
                            height: '100%',
                            background: 'linear-gradient(90deg, #668bff, #34d399)',
                            borderRadius: 999,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Classifications Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 }}>
            <section className="panel" style={{ padding: 20 }}>
              <div className="section-kicker">USER CLASSIFICATION</div>
              <h3 style={{ marginTop: 4, marginBottom: 12 }}>Users by Role</h3>
              <div style={{ width: '100%', height: 210 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.classifications.userRoles}
                      dataKey="count"
                      nameKey="role"
                      cx="50%"
                      cy="50%"
                      outerRadius={72}
                      label
                    >
                      {data.classifications.userRoles.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="panel" style={{ padding: 20 }}>
              <div className="section-kicker">LITERATURE CLASSIFICATION</div>
              <h3 style={{ marginTop: 4, marginBottom: 12 }}>Papers by Source</h3>
              <div style={{ width: '100%', height: 210 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.classifications.paperSources} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="source" tick={{ fill: '#9aa8bc', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#9aa8bc', fontSize: 11 }} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" name="Papers" fill="#668bff" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="panel" style={{ padding: 20 }}>
              <div className="section-kicker">FEATURE CLASSIFICATION</div>
              <h3 style={{ marginTop: 4, marginBottom: 12 }}>Module Usage Totals</h3>
              <div style={{ width: '100%', height: 210 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.classifications.moduleUsage} layout="vertical" margin={{ top: 4, right: 12, left: 24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis type="number" tick={{ fill: '#9aa8bc', fontSize: 11 }} allowDecimals={false} />
                    <YAxis type="category" dataKey="module" tick={{ fill: '#e5e7eb', fontSize: 11 }} width={100} />
                    <Tooltip />
                    <Bar dataKey="count" name="Records" fill="#34d399" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Registered Users Directory */}
          <section className="panel" style={{ padding: 20 }}>
            <div className="panel-head" style={{ marginBottom: 12 }}>
              <div>
                <div className="section-kicker">REGISTERED ACCOUNTS</div>
                <h2>Signed-Up Users ({data.overview.totalUsers})</h2>
              </div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.12)', textAlign: 'left' }}>
                    <th style={{ padding: '8px 10px' }}>Name</th>
                    <th style={{ padding: '8px 10px' }}>Email</th>
                    <th style={{ padding: '8px 10px' }}>Role</th>
                    <th style={{ padding: '8px 10px' }}>Signed Up</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentUsers.map((u) => (
                    <tr key={u._id} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                      <td style={{ padding: '8px 10px', fontWeight: 600 }}>{u.name}</td>
                      <td style={{ padding: '8px 10px', opacity: 0.85 }}>{u.email}</td>
                      <td style={{ padding: '8px 10px' }}>
                        <span className="paper-tag">{u.role || 'researcher'}</span>
                      </td>
                      <td style={{ padding: '8px 10px', opacity: 0.75 }}>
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
    </div>
  );
}
