import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  XCircle,
} from 'lucide-react';
import AnimatedCount from '../AnimatedCount';
import './quiz-history-card.css';

interface RecentAttempt {
  attemptId: string;
  quizTitle?: string;
  paperTitle?: string;
  score: number;
  passed: boolean;
  status: string;
  totalQuestions: number;
  correctCount: number;
  submittedAt?: string;
  startedAt?: string;
}

interface QuizOverviewPayload {
  totalQuizzes: number;
  totalAttempts: number;
  completedCount: number;
  passedCount: number;
  averageScore: number;
  recentAttempts: RecentAttempt[];
}

interface QuizHistoryCardProps {
  headers: Record<string, string>;
  onOpenQuiz: () => void;
  onOpenProgress: () => void;
}

const PASS_MARK = 80;

export default function QuizHistoryCard({
  headers,
  onOpenQuiz,
  onOpenProgress,
}: QuizHistoryCardProps) {
  const [data, setData] = useState<QuizOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const authHeader = headers.Authorization;
  const workspaceId = headers['X-Workspace-Id'];

  useEffect(() => {
    if (!authHeader) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    fetch('/api/quizzes/overview', {
      headers: {
        Authorization: authHeader,
        ...(workspaceId ? { 'X-Workspace-Id': workspaceId } : {}),
      },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: QuizOverviewPayload | null) => {
        if (!active) return;
        setData(payload);
      })
      .catch(() => {
        if (!active) return;
        setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authHeader, workspaceId]);

  const attempts = (data?.recentAttempts || []).slice(0, 4);
  const avg = Math.round(data?.averageScore || 0);
  const passRate =
    data && data.completedCount > 0
      ? Math.round((data.passedCount / data.completedCount) * 100)
      : 0;

  return (
    <section className="panel qhc-card" aria-label="Quizzes history">
      <div className="qhc-head">
        <div className="qhc-title-wrap">
          <span className="qhc-icon" aria-hidden="true">
            <FlaskConical size={18} />
          </span>
          <div>
            <div className="section-kicker">QUIZ &amp; ASSESSMENT HISTORY</div>
            <h2>Recent quizzes</h2>
          </div>
        </div>
        <div className="qhc-actions">
          <button type="button" className="text-link" onClick={onOpenProgress}>
            Progress <ArrowRight size={13} />
          </button>
          <button type="button" className="button secondary qhc-cta" onClick={onOpenQuiz}>
            Open Quiz
          </button>
        </div>
      </div>

      <div className="qhc-stats">
        <div className="qhc-stat">
          <span className="qhc-stat-label">Quizzes</span>
          <strong>
            <AnimatedCount value={data?.totalQuizzes || 0} />
          </strong>
        </div>
        <div className="qhc-stat">
          <span className="qhc-stat-label">Attempts</span>
          <strong>
            <AnimatedCount value={data?.totalAttempts || 0} />
          </strong>
        </div>
        <div className="qhc-stat">
          <span className="qhc-stat-label">Avg Score</span>
          <strong>
            <AnimatedCount value={avg} />%
          </strong>
        </div>
        <div className="qhc-stat">
          <span className="qhc-stat-label">Pass Rate ({PASS_MARK}%)</span>
          <strong className={passRate >= 80 ? 'is-good' : ''}>
            <AnimatedCount value={passRate} />%
          </strong>
        </div>
      </div>

      {loading && !data ? (
        <p className="qhc-empty">Loading quiz history…</p>
      ) : attempts.length > 0 ? (
        <div className="qhc-list">
          {attempts.map((attempt) => {
            const done = attempt.status === 'completed';
            const passed = done && attempt.passed;
            const dateLabel = new Date(
              attempt.submittedAt || attempt.startedAt || Date.now(),
            ).toLocaleDateString();
            return (
              <button
                key={attempt.attemptId}
                type="button"
                className="qhc-row"
                onClick={onOpenQuiz}
              >
                <span className={`qhc-status-icon ${!done ? 'is-pending' : passed ? 'is-pass' : 'is-fail'}`}>
                  {passed ? (
                    <CheckCircle2 size={15} />
                  ) : !done ? (
                    <FlaskConical size={14} />
                  ) : (
                    <XCircle size={15} />
                  )}
                </span>
                <span className="qhc-row-copy">
                  <strong>{attempt.paperTitle || attempt.quizTitle || 'Research quiz'}</strong>
                  <small>
                    {done
                      ? `${attempt.correctCount}/${attempt.totalQuestions} correct · ${dateLabel}`
                      : `In progress · ${dateLabel}`}
                  </small>
                </span>
                <span className={`qhc-score-pill ${!done ? 'is-pending' : passed ? 'is-pass' : 'is-fail'}`}>
                  {done ? `${Math.round(attempt.score)}%` : 'RESUME'}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="qhc-empty-box">
          <p>No quizzes taken yet. Generate a 10-question assessment from any saved paper.</p>
          <button type="button" className="button primary" onClick={onOpenQuiz}>
            Generate first quiz
          </button>
        </div>
      )}
    </section>
  );
}
