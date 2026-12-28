import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock3,
  RefreshCw,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import './learning-bento.css';

interface AttemptItem {
  attemptId: string;
  quizTitle?: string;
  paperTitle?: string;
  score: number;
  passed: boolean;
  status: string;
  totalQuestions: number;
  correctCount: number;
  passingThreshold?: number;
  submittedAt?: string;
  startedAt?: string;
}

interface QuizOverviewData {
  totalQuizzes: number;
  totalAttempts: number;
  completedCount: number;
  passedCount: number;
  averageScore: number;
  recentAttempts: AttemptItem[];
}

interface QuizPaperStat {
  _id: string;
  title: string;
  publicationYear?: number;
  quizCount: number;
  bestScore: number | null;
  completedAttempts: number;
}

interface LearningProgressProps {
  headers: Record<string, string>;
  onOpenQuiz: () => void;
  onOpenFlashcards: () => void;
}

const PASS_MARK = 80;

export default function LearningProgress({
  headers,
  onOpenQuiz,
  onOpenFlashcards,
}: LearningProgressProps) {
  const [overview, setOverview] = useState<QuizOverviewData | null>(null);
  const [papers, setPapers] = useState<QuizPaperStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ovRes, paperRes] = await Promise.all([
        fetch('/api/quizzes/overview', { headers }),
        fetch('/api/quizzes/papers', { headers }),
      ]);
      if (!ovRes.ok) throw new Error('Could not load learning analytics.');
      const ovData = (await ovRes.json()) as QuizOverviewData;
      const paperData = paperRes.ok ? ((await paperRes.json()) as { items?: QuizPaperStat[] }) : { items: [] };
      setOverview(ovData);
      setPapers(Array.isArray(paperData.items) ? paperData.items : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load learning progress.');
    } finally {
      setLoading(false);
    }
  }, [headers]);

  useEffect(() => {
    void load();
  }, [load]);

  const completedAttempts = useMemo(
    () =>
      (overview?.recentAttempts || [])
        .filter((a) => a.status === 'completed')
        .slice()
        .reverse(),
    [overview],
  );

  const chartData = useMemo(
    () =>
      completedAttempts.map((attempt, idx) => ({
        label: `#${idx + 1}`,
        score: Math.round(attempt.score || 0),
        title: attempt.paperTitle || attempt.quizTitle || 'Quiz attempt',
      })),
    [completedAttempts],
  );

  const passRate = overview && overview.completedCount > 0
    ? Math.round((overview.passedCount / overview.completedCount) * 100)
    : 0;

  const papersPracticed = papers.filter((p) => p.completedAttempts > 0).length;
  const papersMastered = papers.filter((p) => (p.bestScore ?? 0) >= PASS_MARK).length;
  const sortedPapers = useMemo(
    () =>
      [...papers].sort(
        (a, b) => (b.completedAttempts > 0 ? 1 : 0) - (a.completedAttempts > 0 ? 1 : 0) || (b.bestScore ?? -1) - (a.bestScore ?? -1),
      ),
    [papers],
  );

  return (
    <section className="lp-shell" aria-label="Learning Progress Dashboard">
      <div className="lb-topbar">
        <div className="lb-topbar-meta">
          <span className="lb-topbar-icon"><BarChart3 size={17} /></span>
          <div>
            <strong>Learning Progress</strong>
            <small>Live quiz mastery metrics · Fixed {PASS_MARK}% pass benchmark</small>
          </div>
        </div>
        <div className="lb-topbar-actions">
          <button type="button" className="lb-btn" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={13} /> Refresh
          </button>
          <button type="button" className="lb-btn" onClick={onOpenFlashcards}>
            Flashcards
          </button>
          <button type="button" className="lb-btn is-primary" onClick={onOpenQuiz}>
            Take Quiz <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {error && (
        <div className="lb-empty" role="alert">
          <span>{error}</span>
          <button type="button" className="lb-btn" onClick={() => void load()}>Retry</button>
        </div>
      )}

      {loading && !overview ? (
        <div className="lb-empty" role="status">Loading your real quiz history and mastery stats…</div>
      ) : overview && (
        <div className="lb-grid">
          {/* Row 1: 4 Utilitarian KPI Bento Cards */}
          <article className="lb-card lb-kpi lb-span-3">
            <div className="lb-kpi-top">
              <span>AVERAGE SCORE</span>
              <Target size={14} />
            </div>
            <div className="lb-kpi-value">{overview.averageScore}%</div>
            <div className="lb-kpi-sub">
              <span>Pass mark {PASS_MARK}%</span>
              <span className={`lb-badge ${overview.completedCount === 0 ? '' : overview.averageScore >= PASS_MARK ? 'is-good' : 'is-warn'}`}>
                {overview.completedCount === 0 ? 'NO DATA' : `${overview.averageScore >= PASS_MARK ? '+' : ''}${overview.averageScore - PASS_MARK}%`}
              </span>
            </div>
          </article>

          <article className="lb-card lb-kpi lb-span-3">
            <div className="lb-kpi-top">
              <span>PASS RATE</span>
              <CheckCircle2 size={14} />
            </div>
            <div className="lb-kpi-value">{passRate}%</div>
            <div className="lb-kpi-sub">
              <span>{overview.passedCount} passed</span>
              <span className="lb-badge">{overview.completedCount} total</span>
            </div>
          </article>

          <article className="lb-card lb-kpi lb-span-3">
            <div className="lb-kpi-top">
              <span>QUIZZES GENERATED</span>
              <TrendingUp size={14} />
            </div>
            <div className="lb-kpi-value">{overview.totalQuizzes}</div>
            <div className="lb-kpi-sub">
              <span>{overview.totalAttempts} total attempts</span>
              <span className="lb-badge">LIVE</span>
            </div>
          </article>

          <article className="lb-card lb-kpi lb-span-3">
            <div className="lb-kpi-top">
              <span>PAPERS PRACTICED</span>
              <Clock3 size={14} />
            </div>
            <div className="lb-kpi-value">
              {papersPracticed}<small style={{ fontSize: '0.52em', color: 'var(--lb-muted)' }}>/{papers.length}</small>
            </div>
            <div className="lb-kpi-sub">
              <span>{papersMastered} mastered ≥{PASS_MARK}%</span>
              <span className={`lb-badge ${papersMastered > 0 ? 'is-good' : ''}`}>
                {papers.length ? Math.round((papersMastered / papers.length) * 100) : 0}%
              </span>
            </div>
          </article>

          {/* Row 2: Score Trajectory Chart (8 cols) + Pass Benchmark Card (4 cols) */}
          <article className="lb-card lb-span-8">
            <div className="lb-card-head">
              <div>
                <div className="lb-kicker">SCORE TRAJECTORY</div>
                <h3>Recent Completed Attempts</h3>
              </div>
              <span className="lb-badge">BENCHMARK {PASS_MARK}%</span>
            </div>
            {chartData.length >= 1 ? (
              <div className="lb-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="lbScoreGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                    <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        background: '#0f172a',
                        border: '1px solid rgba(148,163,184,0.28)',
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <ReferenceLine y={PASS_MARK} stroke="#34d399" strokeDasharray="4 4" />
                    <Area
                      type="monotone"
                      dataKey="score"
                      stroke="#22d3ee"
                      strokeWidth={2}
                      fill="url(#lbScoreGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="lb-empty">
                <span>No completed quiz attempts yet. Complete your first quiz to plot your learning curve.</span>
                <button type="button" className="lb-btn is-primary" onClick={onOpenQuiz}>Start a Quiz</button>
              </div>
            )}
          </article>

          <article className="lb-card lb-span-4">
            <div className="lb-card-head">
              <div>
                <div className="lb-kicker">READINESS SUMMARY</div>
                <h3>Mastery Breakdown</h3>
              </div>
            </div>
            <div className="lb-stat-rows">
              <div className="lb-stat-line">
                <span>Passed (≥{PASS_MARK}%)</span>
                <strong>{overview.passedCount}</strong>
              </div>
              <div className="lb-progress-track">
                <div
                  className="lb-progress-fill is-good"
                  style={{ width: `${overview.completedCount ? (overview.passedCount / overview.completedCount) * 100 : 0}%` }}
                />
              </div>

              <div className="lb-stat-line">
                <span>Needs review (&lt;{PASS_MARK}%)</span>
                <strong>{Math.max(0, overview.completedCount - overview.passedCount)}</strong>
              </div>
              <div className="lb-progress-track">
                <div
                  className="lb-progress-fill is-warn"
                  style={{ width: `${overview.completedCount ? ((overview.completedCount - overview.passedCount) / overview.completedCount) * 100 : 0}%` }}
                />
              </div>

              <div className="lb-stat-line">
                <span>Library coverage</span>
                <strong>{papers.length ? Math.round((papersPracticed / papers.length) * 100) : 0}%</strong>
              </div>
              <div className="lb-progress-track">
                <div
                  className="lb-progress-fill"
                  style={{ width: `${papers.length ? (papersPracticed / papers.length) * 100 : 0}%` }}
                />
              </div>
            </div>
          </article>

          {/* Row 3: Paper Mastery Matrix (7 cols) + Recent Attempts Log (5 cols) */}
          <article className="lb-card lb-span-7">
            <div className="lb-card-head">
              <div>
                <div className="lb-kicker">PAPER MASTERY MATRIX</div>
                <h3>Saved Literature Progress</h3>
              </div>
              <span className="lb-badge">{papers.length} PAPERS</span>
            </div>
            {sortedPapers.length > 0 ? (
              <div className="lb-list">
                {sortedPapers.slice(0, 12).map((paper) => {
                  const score = paper.bestScore;
                  const statusClass = score === null ? '' : score >= PASS_MARK ? 'is-good' : 'is-warn';
                  const statusLabel = score === null ? 'UNSEEN' : score >= PASS_MARK ? 'MASTERED' : 'REVIEW';
                  return (
                    <div className="lb-row" key={paper._id}>
                      <div className="lb-row-top">
                        <span className="lb-row-title">{paper.title}</span>
                        <span className={`lb-badge ${statusClass}`}>{statusLabel}</span>
                      </div>
                      <div className="lb-progress-track">
                        <div
                          className={`lb-progress-fill ${statusClass}`}
                          style={{ width: `${score ?? 0}%` }}
                        />
                      </div>
                      <div className="lb-row-meta">
                        <span>{paper.quizCount} quiz{paper.quizCount === 1 ? '' : 'zes'} · {paper.completedAttempts} attempt{paper.completedAttempts === 1 ? '' : 's'}</span>
                        <strong>{score !== null ? `Best ${Math.round(score)}%` : '—'}</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="lb-empty">Save papers to your library to track mastery across your reading list.</div>
            )}
          </article>

          <article className="lb-card lb-span-5">
            <div className="lb-card-head">
              <div>
                <div className="lb-kicker">ACTIVITY LOG</div>
                <h3>Recent Attempts</h3>
              </div>
              <span className="lb-badge">{overview.recentAttempts.length} SHOWN</span>
            </div>
            {overview.recentAttempts.length > 0 ? (
              <div className="lb-list">
                {overview.recentAttempts.map((attempt) => (
                  <div className="lb-row" key={attempt.attemptId}>
                    <div className="lb-row-top">
                      <span className="lb-row-title">{attempt.paperTitle || attempt.quizTitle || 'Quiz attempt'}</span>
                      <span className={`lb-badge ${attempt.status !== 'completed' ? '' : attempt.passed ? 'is-good' : 'is-bad'}`}>
                        {attempt.status !== 'completed' ? 'IN PROGRESS' : `${Math.round(attempt.score)}%`}
                      </span>
                    </div>
                    <div className="lb-row-meta">
                      <span>{attempt.correctCount}/{attempt.totalQuestions} correct</span>
                      <span>{new Date(attempt.submittedAt || attempt.startedAt || Date.now()).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="lb-empty">Recent quiz attempts will be logged here automatically.</div>
            )}
          </article>
        </div>
      )}
    </section>
  );
}
