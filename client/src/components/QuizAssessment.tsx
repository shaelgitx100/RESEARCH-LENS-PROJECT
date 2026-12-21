import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Flag,
  HelpCircle,
  Lightbulb,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
// The Vite CSS module declaration may be unavailable in the editor's current TS project.
// @ts-ignore - side-effect stylesheet import (quiz-assessment.css)
import './quiz-assessment.css';

interface QuizAssessmentProps {
  headers: Record<string, string>;
  onNotify: (message: string) => void;
}

interface ReadinessInfo {
  ready: boolean;
  status: string;
  reason?: string;
  abstractChars: number;
  extractedChars: number;
  hasPdfSource: boolean;
}

interface QuizPaperItem {
  _id: string;
  title: string;
  authors: string[];
  publicationYear?: number;
  venue: string;
  source: string;
  abstractPreview: string;
  hasPdf: boolean;
  fileName: string;
  quizCount: number;
  latestQuizAt: string | null;
  bestScore: number | null;
  completedAttempts: number;
  readiness: ReadinessInfo;
}

interface QuizQuestion {
  id: string;
  type: 'single' | 'multiple' | 'true_false' | 'reasoning';
  statement: string;
  options: string[];
  correctIndices?: number[];
  explanation?: string;
  hint?: string;
  difficulty: 'Easy' | 'Intermediate' | 'Advanced';
  topic?: string;
  sectionRef?: string;
}

interface AttemptSummary {
  attemptId: string;
  quizId: string;
  paperId?: string;
  quizTitle?: string;
  paperTitle?: string;
  score: number;
  correctCount: number;
  incorrectCount?: number;
  unansweredCount?: number;
  totalQuestions: number;
  passed: boolean;
  status: 'in_progress' | 'completed';
  passingThreshold: number;
  startedAt: string;
  submittedAt: string | null;
  timeTakenSeconds?: number | null;
}

interface QuizSummary {
  quizId: string;
  paperId: string;
  title: string;
  passingThreshold: number;
  timedMode: boolean;
  timeLimitMinutes: number | null;
  questionCount: number;
  difficultyDistribution: { Easy: number; Intermediate: number; Advanced: number };
  generationMetadata?: { model?: string; sourceType?: string; generatedAt?: string };
  createdAt: string;
  attempts: AttemptSummary[];
}

interface ActiveAttempt extends AttemptSummary {
  questions: QuizQuestion[];
  selectedAnswers: Record<string, number[]>;
  flaggedQuestionIds: string[];
  timedMode: boolean;
  timeLimitMinutes: number | null;
  difficultyBreakdown: Record<string, { total: number; correct: number; percentage: number }>;
  topicBreakdown: Array<{ topic: string; total: number; correct: number; percentage: number }>;
}

interface OverviewData {
  totalQuizzes: number;
  totalAttempts: number;
  completedCount: number;
  passedCount: number;
  averageScore: number;
  recentAttempts: AttemptSummary[];
}

type ViewMode = 'library' | 'taking' | 'results' | 'review';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

async function readApiJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  let data: any = {};
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(response.ok ? 'Invalid server response.' : `Request failed (${response.status}).`);
  }
  if (!response.ok) {
    throw new Error(data?.error || `Request failed (${response.status}).`);
  }
  return data as T;
}

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds < 0) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export default function QuizAssessment({ headers, onNotify }: QuizAssessmentProps) {
  const reducedMotion = useReducedMotion();
  const [view, setView] = useState<ViewMode>('library');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [overview, setOverview] = useState<OverviewData>({
    totalQuizzes: 0,
    totalAttempts: 0,
    completedCount: 0,
    passedCount: 0,
    averageScore: 0,
    recentAttempts: [],
  });
  const [papers, setPapers] = useState<QuizPaperItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'has_quiz' | 'needs_text'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'quizzes'>('recent');

  const [selectedPaperId, setSelectedPaperId] = useState('');
  const [paperQuizzes, setPaperQuizzes] = useState<QuizSummary[]>([]);
  const [loadingPaperQuizzes, setLoadingPaperQuizzes] = useState(false);

  const passingThreshold = 80;
  const [timedMode, setTimedMode] = useState(false);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(15);
  const [generating, setGenerating] = useState(false);

  const [activeAttempt, setActiveAttempt] = useState<ActiveAttempt | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number[]>>({});
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [showHint, setShowHint] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  const autoSaveTimerRef = useRef<number | null>(null);
  const submitRef = useRef<() => void>(() => {});

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [overviewRes, papersRes] = await Promise.all([
        fetch('/api/quizzes/overview', { headers }),
        fetch('/api/quizzes/papers', { headers }),
      ]);
      const [overviewData, papersData] = await Promise.all([
        readApiJson<OverviewData>(overviewRes),
        readApiJson<{ items: QuizPaperItem[] }>(papersRes),
      ]);
      setOverview(overviewData);
      setPapers(papersData.items || []);
    } catch (err: any) {
      setError(err?.message || 'Could not load Quiz & Assessment data.');
    } finally {
      setLoading(false);
    }
  }, [headers]);

  const loadPaperQuizzes = useCallback(
    async (paperId: string) => {
      if (!paperId) {
        setPaperQuizzes([]);
        return;
      }
      setLoadingPaperQuizzes(true);
      try {
        const res = await fetch(`/api/quizzes/paper/${encodeURIComponent(paperId)}`, { headers });
        const data = await readApiJson<{ quizzes: QuizSummary[] }>(res);
        setPaperQuizzes(data.quizzes || []);
      } catch (err: any) {
        setError(err?.message || 'Could not load quizzes for this paper.');
      } finally {
        setLoadingPaperQuizzes(false);
      }
    },
    [headers],
  );

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (selectedPaperId) {
      void loadPaperQuizzes(selectedPaperId);
    } else {
      setPaperQuizzes([]);
    }
  }, [selectedPaperId, loadPaperQuizzes]);

  const selectedPaper = useMemo(
    () => papers.find((p) => p._id === selectedPaperId) || null,
    [papers, selectedPaperId],
  );

  const filteredPapers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = papers.filter((p) => {
      if (statusFilter === 'ready' && !p.readiness.ready) return false;
      if (statusFilter === 'has_quiz' && p.quizCount === 0) return false;
      if (statusFilter === 'needs_text' && p.readiness.ready) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.authors.some((a) => a.toLowerCase().includes(q)) ||
        p.venue.toLowerCase().includes(q) ||
        p.abstractPreview.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'title') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortBy === 'quizzes') {
      return [...list].sort((a, b) => b.quizCount - a.quizCount);
    }
    return list;
  }, [papers, searchQuery, statusFilter, sortBy]);

  // Timed mode countdown
  useEffect(() => {
    if (view !== 'taking' || !activeAttempt?.timedMode || !activeAttempt.timeLimitMinutes) {
      setRemainingSeconds(null);
      return;
    }
    const deadline = new Date(activeAttempt.startedAt).getTime() + activeAttempt.timeLimitMinutes * 60_000;
    const tick = () => {
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left === 0) {
        submitRef.current();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [view, activeAttempt]);

  const persistProgress = useCallback(
    (attemptId: string, answers: Record<string, number[]>, flags: string[]) => {
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = window.setTimeout(() => {
        void fetch(`/api/quizzes/attempts/${encodeURIComponent(attemptId)}/progress`, {
          method: 'PATCH',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ selectedAnswers: answers, flaggedQuestionIds: flags }),
        }).catch(() => {});
      }, 450);
    },
    [headers],
  );

  const startAttempt = async (quizId: string, resume = true) => {
    setError('');
    try {
      const res = await fetch(`/api/quizzes/${encodeURIComponent(quizId)}/attempts`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume }),
      });
      const data = await readApiJson<{ attempt: ActiveAttempt; resumed?: boolean }>(res);
      setActiveAttempt(data.attempt);
      setSelectedAnswers(data.attempt.selectedAnswers || {});
      setFlaggedIds(data.attempt.flaggedQuestionIds || []);
      setCurrentIndex(0);
      setShowHint(false);
      setConfirmSubmit(false);
      setView('taking');
      if (data.resumed) onNotify('Resumed your unfinished quiz attempt.');
    } catch (err: any) {
      setError(err?.message || 'Could not start quiz attempt.');
    }
  };

  const openAttemptReview = async (attemptId: string, targetView: ViewMode = 'results') => {
    setError('');
    try {
      const res = await fetch(`/api/quizzes/attempts/${encodeURIComponent(attemptId)}`, { headers });
      const data = await readApiJson<{ attempt: ActiveAttempt }>(res);
      setActiveAttempt(data.attempt);
      if (data.attempt.status === 'in_progress') {
        setSelectedAnswers(data.attempt.selectedAnswers || {});
        setFlaggedIds(data.attempt.flaggedQuestionIds || []);
        setCurrentIndex(0);
        setView('taking');
      } else {
        setView(targetView);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not load quiz attempt.');
    }
  };

  const handleGenerateQuiz = async () => {
    if (!selectedPaper) return;
    if (!selectedPaper.readiness.ready) {
      setError(
        selectedPaper.readiness.reason ||
          'This paper needs at least 80 characters of extracted text or an abstract before generating a quiz.',
      );
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const res = await fetch('/api/quizzes/generate', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: selectedPaper._id,
          passingThreshold,
          timedMode,
          timeLimitMinutes: timedMode ? timeLimitMinutes : null,
        }),
      });
      const data = await readApiJson<{ quiz: QuizSummary }>(res);
      onNotify('Generated a fresh 10-question quiz.');
      await Promise.all([loadDashboard(), loadPaperQuizzes(selectedPaper._id)]);
      await startAttempt(data.quiz.quizId, false);
    } catch (err: any) {
      setError(err?.message || 'Could not generate quiz. Please try again.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDeleteAttempt = async (attemptId: string) => {
    if (!window.confirm('Delete this quiz result and score from your history?')) return;
    setError('');
    try {
      const res = await fetch(`/api/quizzes/attempts/${encodeURIComponent(attemptId)}`, {
        method: 'DELETE',
        headers,
      });
      await readApiJson<{ ok: boolean }>(res);
      onNotify('Quiz result deleted.');
      await Promise.all([
        loadDashboard(),
        selectedPaperId ? loadPaperQuizzes(selectedPaperId) : Promise.resolve(),
      ]);
    } catch (err: any) {
      setError(err?.message || 'Could not delete quiz result.');
    }
  };

  const handleResetQuizScores = async (quizId: string) => {
    if (!window.confirm('Clear all previous results and scores for this quiz? The quiz questions will remain saved.')) {
      return;
    }
    setError('');
    try {
      const res = await fetch(`/api/quizzes/${encodeURIComponent(quizId)}/attempts`, {
        method: 'DELETE',
        headers,
      });
      await readApiJson<{ ok: boolean }>(res);
      onNotify('Quiz scores cleared.');
      await Promise.all([
        loadDashboard(),
        selectedPaperId ? loadPaperQuizzes(selectedPaperId) : Promise.resolve(),
      ]);
    } catch (err: any) {
      setError(err?.message || 'Could not clear quiz scores.');
    }
  };

  const handleResetAllResults = async () => {
    if (!window.confirm('Reset and permanently delete ALL previous quiz results and scores? Your saved quizzes will not be deleted.')) {
      return;
    }
    setError('');
    try {
      const res = await fetch('/api/quizzes/attempts', {
        method: 'DELETE',
        headers,
      });
      await readApiJson<{ ok: boolean }>(res);
      onNotify('All previous quiz results and scores have been reset.');
      await Promise.all([
        loadDashboard(),
        selectedPaperId ? loadPaperQuizzes(selectedPaperId) : Promise.resolve(),
      ]);
    } catch (err: any) {
      setError(err?.message || 'Could not reset quiz results.');
    }
  };

  const handleDeleteQuiz = async (quizId: string) => {
    if (!window.confirm('Delete this quiz? Completed attempt scores in your history will be preserved.')) {
      return;
    }
    setError('');
    try {
      const res = await fetch(`/api/quizzes/${encodeURIComponent(quizId)}`, {
        method: 'DELETE',
        headers,
      });
      await readApiJson<{ ok: boolean }>(res);
      onNotify('Quiz deleted.');
      await Promise.all([
        loadDashboard(),
        selectedPaperId ? loadPaperQuizzes(selectedPaperId) : Promise.resolve(),
      ]);
    } catch (err: any) {
      setError(err?.message || 'Could not delete quiz.');
    }
  };

  const handleOptionToggle = (question: QuizQuestion, optionIndex: number) => {
    if (!activeAttempt) return;
    setSelectedAnswers((prev) => {
      const current = prev[question.id] || [];
      let nextForQuestion: number[];
      if (question.type === 'multiple') {
        nextForQuestion = current.includes(optionIndex)
          ? current.filter((idx) => idx !== optionIndex)
          : [...current, optionIndex].sort((a, b) => a - b);
      } else {
        nextForQuestion = [optionIndex];
      }
      const next = { ...prev, [question.id]: nextForQuestion };
      persistProgress(activeAttempt.attemptId, next, flaggedIds);
      return next;
    });
  };

  const handleToggleFlag = (questionId: string) => {
    if (!activeAttempt) return;
    setFlaggedIds((prev) => {
      const next = prev.includes(questionId)
        ? prev.filter((id) => id !== questionId)
        : [...prev, questionId];
      persistProgress(activeAttempt.attemptId, selectedAnswers, next);
      return next;
    });
  };

  const handleSubmitQuiz = useCallback(async () => {
    if (!activeAttempt || submitting) return;
    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(
        `/api/quizzes/attempts/${encodeURIComponent(activeAttempt.attemptId)}/submit`,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            selectedAnswers,
            flaggedQuestionIds: flaggedIds,
          }),
        },
      );
      const data = await readApiJson<{ attempt: ActiveAttempt }>(res);
      setActiveAttempt(data.attempt);
      setConfirmSubmit(false);
      setView('results');
      onNotify(
        data.attempt.passed
          ? `Quiz passed with ${data.attempt.score}%!`
          : `Quiz submitted — ${data.attempt.score}%. Review answers to improve.`,
      );
      void loadDashboard();
      if (data.attempt.paperId) void loadPaperQuizzes(data.attempt.paperId);
    } catch (err: any) {
      setError(err?.message || 'Could not submit quiz.');
    } finally {
      setSubmitting(false);
    }
  }, [activeAttempt, submitting, headers, selectedAnswers, flaggedIds, onNotify, loadDashboard, loadPaperQuizzes]);

  submitRef.current = () => {
    void handleSubmitQuiz();
  };

  // Keyboard shortcuts while taking a quiz
  useEffect(() => {
    if (view !== 'taking' || !activeAttempt) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight' && currentIndex < activeAttempt.questions.length - 1) {
        setCurrentIndex((i) => i + 1);
        setShowHint(false);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        setCurrentIndex((i) => i - 1);
        setShowHint(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, activeAttempt, currentIndex]);

  const backToLibrary = () => {
    setView('library');
    setActiveAttempt(null);
    setConfirmSubmit(false);
    void loadDashboard();
    if (selectedPaperId) void loadPaperQuizzes(selectedPaperId);
  };

  // VIEW: Taking Quiz
  if (view === 'taking' && activeAttempt) {
    const questions = activeAttempt.questions || [];
    const currentQ = questions[currentIndex];
    const answeredCount = questions.filter((q) => (selectedAnswers[q.id] || []).length > 0).length;
    const progressPct = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;
    const currentSelected = currentQ ? selectedAnswers[currentQ.id] || [] : [];
    const isFlagged = currentQ ? flaggedIds.includes(currentQ.id) : false;

    return (
      <div className="qz-player">
        <div className="qz-player-top">
          <div>
            <button type="button" className="button secondary" onClick={backToLibrary}>
              <ArrowLeft size={14} /> Exit (progress saved)
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {remainingSeconds !== null && (
              <span className={`qz-pill ${remainingSeconds < 60 ? 'is-fail' : 'is-intermediate'}`}>
                <Clock size={13} /> {formatDuration(remainingSeconds)}
              </span>
            )}
            <span className="qz-pill">
              Question {currentIndex + 1} / {questions.length}
            </span>
          </div>
        </div>

        <div className="panel" style={{ padding: '16px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 8 }}>
            <strong style={{ fontSize: 15 }}>{activeAttempt.quizTitle}</strong>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>{answeredCount} of {questions.length} answered</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>{activeAttempt.paperTitle}</div>
          <div className="qz-progress-track">
            <div className="qz-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        <div className="qz-dot-nav" role="navigation" aria-label="Question navigation">
          {questions.map((q, idx) => {
            const answered = (selectedAnswers[q.id] || []).length > 0;
            const flagged = flaggedIds.includes(q.id);
            return (
              <button
                key={q.id}
                type="button"
                className={`qz-dot-btn${answered ? ' is-answered' : ''}${flagged ? ' is-flagged' : ''}${idx === currentIndex ? ' is-current' : ''}`}
                onClick={() => {
                  setCurrentIndex(idx);
                  setShowHint(false);
                }}
                aria-label={`Question ${idx + 1}${answered ? ', answered' : ''}${flagged ? ', flagged' : ''}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {error && <div className="alert" role="alert">{error}</div>}

        <AnimatePresence mode="wait">
          {currentQ && (
            <motion.div
              key={currentQ.id}
              className="qz-question-card"
              initial={reducedMotion ? undefined : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <span className={`qz-pill is-${currentQ.difficulty.toLowerCase()}`}>{currentQ.difficulty}</span>
                  <span className="qz-pill">
                    {currentQ.type === 'multiple'
                      ? 'Select all that apply'
                      : currentQ.type === 'true_false'
                        ? 'True / False'
                        : currentQ.type === 'reasoning'
                          ? 'Analytical reasoning'
                          : 'Single choice'}
                  </span>
                  {currentQ.topic && <span className="qz-pill">{currentQ.topic}</span>}
                </div>
                <button
                  type="button"
                  className="button secondary"
                  style={{ padding: '5px 10px', fontSize: 12, color: isFlagged ? '#fbbf24' : undefined }}
                  onClick={() => handleToggleFlag(currentQ.id)}
                >
                  <Flag size={13} /> {isFlagged ? 'Flagged' : 'Flag for review'}
                </button>
              </div>

              <h3 className="qz-question-text">{currentQ.statement}</h3>

              <div className="qz-options-list" role={currentQ.type === 'multiple' ? 'group' : 'radiogroup'}>
                {currentQ.options.map((opt, idx) => {
                  const isSelected = currentSelected.includes(idx);
                  return (
                    <label
                      key={`${currentQ.id}-${idx}`}
                      className={`qz-option-btn${isSelected ? ' is-selected' : ''}`}
                    >
                      <input
                        className="qz-answer-input"
                        type={currentQ.type === 'multiple' ? 'checkbox' : 'radio'}
                        name={`quiz-${activeAttempt.attemptId}-${currentQ.id}`}
                        checked={isSelected}
                        onChange={() => handleOptionToggle(currentQ, idx)}
                        aria-label={`${currentQ.type === 'true_false' ? opt[0] : OPTION_LETTERS[idx]}. ${opt}`}
                      />
                      <span className="qz-answer-orbit" aria-hidden="true" />
                      <span className="qz-option-key">
                        {currentQ.type === 'true_false' ? opt[0] : OPTION_LETTERS[idx]}
                      </span>
                      <span className="qz-option-copy">{opt}</span>
                    </label>
                  );
                })}
              </div>

              {currentQ.hint && (
                <div>
                  <button
                    type="button"
                    className="button secondary"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => setShowHint((v) => !v)}
                  >
                    <Lightbulb size={13} /> {showHint ? 'Hide hint' : 'Show hint'}
                  </button>
                  {showHint && <div className="qz-hint-box" style={{ marginTop: 8 }}>{currentQ.hint}</div>}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="qz-player-footer">
          <button
            type="button"
            className="button secondary"
            disabled={currentIndex === 0}
            onClick={() => {
              setCurrentIndex((i) => Math.max(0, i - 1));
              setShowHint(false);
            }}
          >
            <ArrowLeft size={15} /> Previous
          </button>

          <div style={{ display: 'flex', gap: 10 }}>
            {currentIndex < questions.length - 1 ? (
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  setCurrentIndex((i) => Math.min(questions.length - 1, i + 1));
                  setShowHint(false);
                }}
              >
                Next <ArrowRight size={15} />
              </button>
            ) : (
              <button
                type="button"
                className="button primary"
                onClick={() => setConfirmSubmit(true)}
                disabled={submitting}
              >
                Submit Quiz <CheckCircle2 size={15} />
              </button>
            )}
          </div>
        </div>

        {confirmSubmit && (
          <div className="overlay" onMouseDown={() => setConfirmSubmit(false)}>
            <div className="modal" onMouseDown={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
              <div className="section-kicker">CONFIRM SUBMISSION</div>
              <h2>Ready to submit your quiz?</h2>
              <p>
                You have answered <strong>{answeredCount}</strong> of <strong>{questions.length}</strong> questions.
                {questions.length - answeredCount > 0 && (
                  <> {questions.length - answeredCount} unanswered question(s) will be marked incorrect.</>
                )}
              </p>
              {flaggedIds.length > 0 && (
                <p style={{ color: '#fbbf24' }}>You have {flaggedIds.length} question(s) flagged for review.</p>
              )}
              <div className="modal-footer">
                <button type="button" className="button secondary" onClick={() => setConfirmSubmit(false)} disabled={submitting}>
                  Keep reviewing
                </button>
                <button type="button" className="button primary" onClick={() => void handleSubmitQuiz()} disabled={submitting}>
                  {submitting ? 'Grading…' : 'Confirm & Submit'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // VIEW: Results Dashboard
  if (view === 'results' && activeAttempt) {
    return (
      <div className="qz-player">
        <div className="qz-results-hero">
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
            <motion.div
              className={`qz-score-ring ${activeAttempt.passed ? 'is-pass' : 'is-fail'}`}
              initial={reducedMotion ? undefined : { scale: 0.75, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            >
              {activeAttempt.score}%
            </motion.div>
            <div>
              <span className={`qz-pill ${activeAttempt.passed ? 'is-pass' : 'is-fail'}`}>
                {activeAttempt.passed ? <Trophy size={13} /> : <XCircle size={13} />}
                {activeAttempt.passed ? 'PASSED' : 'NOT PASSED'} · Pass mark {activeAttempt.passingThreshold}%
              </span>
              <h2 style={{ margin: '10px 0 4px', fontSize: 22 }}>{activeAttempt.quizTitle}</h2>
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>{activeAttempt.paperTitle}</p>
            </div>
          </div>
        </div>

        <div className="qz-stats-grid">
          <div className="qz-stat-card">
            <span className="qz-stat-label">Total Questions</span>
            <span className="qz-stat-value">{activeAttempt.totalQuestions}</span>
          </div>
          <div className="qz-stat-card">
            <span className="qz-stat-label">Correct</span>
            <span className="qz-stat-value" style={{ color: '#34d399' }}>{activeAttempt.correctCount}</span>
          </div>
          <div className="qz-stat-card">
            <span className="qz-stat-label">Incorrect</span>
            <span className="qz-stat-value" style={{ color: '#f87171' }}>{activeAttempt.incorrectCount ?? 0}</span>
          </div>
          <div className="qz-stat-card">
            <span className="qz-stat-label">Unanswered / Time</span>
            <span className="qz-stat-value">
              {activeAttempt.unansweredCount ?? 0}
              {activeAttempt.timedMode && (
                <span style={{ fontSize: 14, color: 'var(--muted)', marginLeft: 8 }}>
                  ({formatDuration(activeAttempt.timeTakenSeconds)})
                </span>
              )}
            </span>
          </div>
        </div>

        <div className="qz-breakdown-grid">
          <section className="panel" style={{ padding: 18 }}>
            <h3 style={{ margin: '0 0 14px', fontSize: 14 }}>Difficulty Breakdown</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {Object.entries(activeAttempt.difficultyBreakdown || {}).map(([level, stats]) => (
                <div className="qz-bar-row" key={level}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{level}</span>
                    <strong>{stats.correct}/{stats.total} ({stats.percentage}%)</strong>
                  </div>
                  <div className="qz-bar-track">
                    <div className="qz-bar-fill" style={{ width: `${stats.percentage}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="panel" style={{ padding: 18 }}>
            <h3 style={{ margin: '0 0 14px', fontSize: 14 }}>Topic Performance</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {(activeAttempt.topicBreakdown || []).map((item) => (
                <div className="qz-bar-row" key={item.topic}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span>{item.topic}</span>
                    <strong>{item.correct}/{item.total} ({item.percentage}%)</strong>
                  </div>
                  <div className="qz-bar-track">
                    <div className="qz-bar-fill" style={{ width: `${item.percentage}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button type="button" className="button primary" onClick={() => setView('review')}>
            <HelpCircle size={15} /> Review All Answers
          </button>
          <button type="button" className="button secondary" onClick={() => void startAttempt(activeAttempt.quizId, false)}>
            <RotateCcw size={15} /> Retake This Quiz
          </button>
          {activeAttempt.paperId && (
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setSelectedPaperId(activeAttempt.paperId || '');
                backToLibrary();
              }}
            >
              <Sparkles size={15} /> Generate New Quiz
            </button>
          )}
          <button type="button" className="button secondary" onClick={backToLibrary}>
            <ArrowLeft size={15} /> Back to Paper Quizzes
          </button>
        </div>
      </div>
    );
  }

  // VIEW: Answer Review
  if (view === 'review' && activeAttempt) {
    return (
      <div className="qz-player">
        <div className="qz-player-top">
          <button type="button" className="button secondary" onClick={() => setView('results')}>
            <ArrowLeft size={14} /> Back to Results
          </button>
          <span className={`qz-pill ${activeAttempt.passed ? 'is-pass' : 'is-fail'}`}>
            Score: {activeAttempt.score}% ({activeAttempt.correctCount}/{activeAttempt.totalQuestions})
          </span>
        </div>

        {(activeAttempt.questions || []).map((q, idx) => {
          const userSelected = activeAttempt.selectedAnswers?.[q.id] || [];
          const correctSet = q.correctIndices || [];
          const isUnanswered = userSelected.length === 0;
          const isCorrect =
            !isUnanswered &&
            userSelected.length === correctSet.length &&
            userSelected.every((v) => correctSet.includes(v));

          return (
            <article className="qz-review-card" key={q.id}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="qz-pill">Q{idx + 1}</span>
                  <span className={`qz-pill is-${q.difficulty.toLowerCase()}`}>{q.difficulty}</span>
                  {q.sectionRef && <span className="qz-pill">{q.sectionRef}</span>}
                </div>
                <span className={`qz-pill ${isCorrect ? 'is-pass' : 'is-fail'}`}>
                  {isCorrect ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                  {isUnanswered ? 'Unanswered' : isCorrect ? 'Correct' : 'Incorrect'}
                </span>
              </div>

              <h3 className="qz-question-text">{q.statement}</h3>

              <div className="qz-options-list">
                {q.options.map((opt, optIdx) => {
                  const wasChosen = userSelected.includes(optIdx);
                  const isRightOpt = correctSet.includes(optIdx);
                  const cls = isRightOpt ? 'is-correct' : wasChosen && !isRightOpt ? 'is-wrong' : '';
                  return (
                    <div key={`${q.id}-rev-${optIdx}`} className={`qz-option-btn ${cls}`} style={{ cursor: 'default' }}>
                      <span className="qz-option-key">{q.type === 'true_false' ? opt[0] : OPTION_LETTERS[optIdx]}</span>
                      <div style={{ flex: 1 }}>
                        <span>{opt}</span>
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                          {isRightOpt && 'Correct answer'}
                          {isRightOpt && wasChosen && ' · Your selection'}
                          {!isRightOpt && wasChosen && 'Your selection (incorrect)'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {q.explanation && (
                <div className="qz-explanation-box">
                  <strong>Explanation:</strong> {q.explanation}
                </div>
              )}
            </article>
          );
        })}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button type="button" className="button secondary" onClick={() => void startAttempt(activeAttempt.quizId, false)}>
            <RotateCcw size={15} /> Retake This Quiz
          </button>
          <button type="button" className="button secondary" onClick={backToLibrary}>
            <ArrowLeft size={15} /> Back to Paper Quizzes
          </button>
        </div>
      </div>
    );
  }

  // VIEW: Library / Dashboard
  return (
    <div className="qz-shell">
      <div className="qz-stats-grid">
        <div className="qz-stat-card">
          <span className="qz-stat-label">Quizzes Generated</span>
          <span className="qz-stat-value">{overview.totalQuizzes}</span>
          <span className="qz-stat-sub">Across your workspace papers</span>
        </div>
        <div className="qz-stat-card">
          <span className="qz-stat-label">Total Attempts</span>
          <span className="qz-stat-value">{overview.totalAttempts}</span>
          <span className="qz-stat-sub">{overview.completedCount} completed</span>
        </div>
        <div className="qz-stat-card">
          <span className="qz-stat-label">Average Score</span>
          <span className="qz-stat-value">{overview.completedCount ? `${overview.averageScore}%` : '—'}</span>
          <span className="qz-stat-sub">Completed assessments</span>
        </div>
        <div className="qz-stat-card">
          <span className="qz-stat-label">Passed Assessments</span>
          <span className="qz-stat-value" style={{ color: '#34d399' }}>{overview.passedCount}</span>
          <span className="qz-stat-sub">Fixed pass mark: 80%</span>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={16} />
          <span>{error}</span>
          <button type="button" className="icon-btn" style={{ marginLeft: 'auto' }} onClick={() => setError('')} aria-label="Dismiss error">
            <X size={15} />
          </button>
        </div>
      )}

      <div className="qz-toolbar">
        <div className="qz-search-wrap">
          <Search size={16} />
          <input
            type="search"
            className="qz-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search papers by title, author, or venue…"
          />
        </div>
        <div className="qz-filter-group">
          <select className="qz-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)} aria-label="Filter papers">
            <option value="all">All papers</option>
            <option value="ready">Ready for quiz</option>
            <option value="has_quiz">With quizzes</option>
            <option value="needs_text">Needs extraction / abstract</option>
          </select>
          <select className="qz-select" value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} aria-label="Sort papers">
            <option value="recent">Sort: Recent</option>
            <option value="title">Sort: Title</option>
            <option value="quizzes">Sort: Most quizzes</option>
          </select>
          {selectedPaper && (
            <button type="button" className="button secondary" style={{ padding: '7px 11px', fontSize: 12 }} onClick={() => setSelectedPaperId('')}>
              Clear selection
            </button>
          )}
        </div>
      </div>

      <div className="qz-main-grid">
        <section>
          {loading ? (
            <div className="panel qz-placeholder-panel">
              <div className="qz-spinner" />
              <p>Loading your research library…</p>
            </div>
          ) : filteredPapers.length === 0 ? (
            <div className="panel qz-placeholder-panel">
              <FileText size={28} color="var(--muted)" />
              <h3>No matching papers</h3>
              <p>Save papers to your Literature Library or upload a PDF to start generating quizzes.</p>
            </div>
          ) : (
            <div className="qz-paper-list">
              {filteredPapers.map((paper) => {
                const isSelected = paper._id === selectedPaperId;
                return (
                  <button
                    key={paper._id}
                    type="button"
                    className={`qz-paper-card${isSelected ? ' is-selected' : ''}`}
                    onClick={() => setSelectedPaperId(paper._id)}
                  >
                    <div className="qz-paper-card-top">
                      <span className="qz-paper-icon"><FileText size={16} /></span>
                      <span className={`qz-pill ${paper.readiness.ready ? 'is-ready' : 'is-warn'}`}>
                        {paper.readiness.ready ? 'Ready' : 'Needs text'}
                      </span>
                    </div>
                    <h3 className="qz-paper-title">{paper.title}</h3>
                    <div className="qz-paper-meta">
                      {paper.authors.slice(0, 2).join(', ') || 'Authors unavailable'}
                      {paper.publicationYear ? ` · ${paper.publicationYear}` : ''}
                      {paper.venue ? ` · ${paper.venue}` : ''}
                    </div>
                    <p className="qz-paper-abstract">
                      {paper.abstractPreview || 'No abstract preview available.'}
                    </p>
                    <div className="qz-paper-footer">
                      <span>{paper.quizCount} {paper.quizCount === 1 ? 'quiz' : 'quizzes'}</span>
                      <span>{paper.bestScore !== null ? `Best: ${paper.bestScore}%` : 'No attempts yet'}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <aside className="panel qz-detail-panel" style={{ padding: 18 }}>
          {!selectedPaper ? (
            <div className="qz-placeholder-panel" style={{ padding: '32px 14px' }}>
              <Sparkles size={26} color="var(--accent)" />
              <h3 style={{ margin: 0 }}>Select a Research Paper</h3>
              <p style={{ margin: 0 }}>
                Choose any paper from your library to generate a fresh 10-question AI assessment or review previous quizzes.
              </p>
            </div>
          ) : (
            <>
              <div>
                <div className="section-kicker">SELECTED PAPER</div>
                <h3 style={{ margin: '6px 0 4px', fontSize: 15.5, lineHeight: 1.38 }}>{selectedPaper.title}</h3>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                  {selectedPaper.authors.slice(0, 3).join(', ') || 'Authors unavailable'}
                  {selectedPaper.publicationYear ? ` · ${selectedPaper.publicationYear}` : ''}
                </div>
              </div>

              {!selectedPaper.readiness.ready && (
                <div className="alert" role="status" style={{ fontSize: 12 }}>
                  {selectedPaper.readiness.reason || 'Insufficient readable text for quiz generation.'}
                </div>
              )}

              <div className="qz-config-grid">
                <label className="qz-config-field">
                  Pass mark (%)
                  <input
                    type="text"
                    value="80% (fixed)"
                    readOnly
                    aria-readonly="true"
                  />
                </label>
                <label className="qz-config-field">
                  Time limit (min)
                  <input
                    type="number"
                    min={1}
                    max={120}
                    disabled={!timedMode}
                    value={timeLimitMinutes}
                    onChange={(e) => setTimeLimitMinutes(Math.min(120, Math.max(1, Number(e.target.value) || 15)))}
                  />
                </label>
              </div>

              <label className="qz-toggle-row">
                <span>Enable timed mode</span>
                <input
                  type="checkbox"
                  checked={timedMode}
                  onChange={(e) => setTimedMode(e.target.checked)}
                />
              </label>

              <button
                type="button"
                className="button primary"
                style={{ width: '100%', justifyContent: 'center' }}
                disabled={generating || !selectedPaper.readiness.ready}
                onClick={() => void handleGenerateQuiz()}
              >
                {generating ? (
                  <>
                    <span className="qz-spinner" /> Generating 10 AI questions…
                  </>
                ) : (
                  <>
                    <Sparkles size={15} /> {paperQuizzes.length > 0 ? 'Generate New Quiz' : 'Generate Quiz'}
                  </>
                )}
              </button>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span className="section-kicker">QUIZ HISTORY ({paperQuizzes.length})</span>
                  <button type="button" className="icon-btn" onClick={() => void loadPaperQuizzes(selectedPaper._id)} aria-label="Refresh quiz history">
                    <RefreshCw size={14} />
                  </button>
                </div>

                {loadingPaperQuizzes ? (
                  <p style={{ fontSize: 12, color: 'var(--muted)' }}>Loading quiz history…</p>
                ) : paperQuizzes.length === 0 ? (
                  <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
                    No quizzes generated for this paper yet.
                  </p>
                ) : (
                  <div className="qz-history-list">
                    {paperQuizzes.map((quiz) => {
                      const latestCompleted = quiz.attempts.find((a) => a.status === 'completed');
                      const unfinished = quiz.attempts.find((a) => a.status === 'in_progress');

                      return (
                        <div className="qz-history-card" key={quiz.quizId}>
                          <div className="qz-history-head">
                            <strong>{quiz.title}</strong>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => void handleDeleteQuiz(quiz.quizId)}
                              aria-label={`Delete ${quiz.title}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <div className="qz-history-meta">
                            <span>{quiz.questionCount} questions</span>
                            <span>· Pass: {quiz.passingThreshold}%</span>
                            {latestCompleted && (
                              <span className={`qz-pill ${latestCompleted.passed ? 'is-pass' : 'is-fail'}`}>
                                Last: {latestCompleted.score}%
                              </span>
                            )}
                          </div>
                          <div className="qz-history-actions">
                            {unfinished ? (
                              <button type="button" className="button primary" onClick={() => void startAttempt(quiz.quizId, true)}>
                                <Play size={13} /> Resume
                              </button>
                            ) : (
                              <button type="button" className="button primary" onClick={() => void startAttempt(quiz.quizId, false)}>
                                <RotateCcw size={13} /> {latestCompleted ? 'Retake Quiz' : 'Start Quiz'}
                              </button>
                            )}
                            {latestCompleted && (
                              <button
                                type="button"
                                className="button secondary"
                                onClick={() => void openAttemptReview(latestCompleted.attemptId, 'review')}
                              >
                                Review Answers
                              </button>
                            )}
                            {quiz.attempts.length > 0 && (
                              <button
                                type="button"
                                className="button secondary"
                                onClick={() => void handleResetQuizScores(quiz.quizId)}
                              >
                                <RotateCcw size={12} /> Clear Scores
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </div>

      {overview.recentAttempts.length > 0 && (
        <section className="panel" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
            <div className="section-kicker" style={{ marginBottom: 0 }}>RECENT ACTIVITY</div>
            <button
              type="button"
              className="button secondary"
              style={{ padding: '6px 12px', fontSize: 12 }}
              onClick={() => void handleResetAllResults()}
            >
              <Trash2 size={13} /> Reset All Results
            </button>
          </div>
          <div className="qz-recent-list">
            {overview.recentAttempts.map((item) => (
              <div className="qz-recent-item" key={item.attemptId}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>{item.quizTitle || 'Quiz attempt'}</strong>
                  <span className={`qz-pill ${item.status === 'completed' ? (item.passed ? 'is-pass' : 'is-fail') : 'is-intermediate'}`}>
                    {item.status === 'completed' ? `${item.score}%` : 'In progress'}
                  </span>
                </div>
                <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{item.paperTitle || 'Saved paper'}</span>
                <div style={{ display: 'flex', gap: 8, marginTop: 4, alignItems: 'center' }}>
                  <button
                    type="button"
                    className="button secondary"
                    style={{ padding: '5px 10px', fontSize: 11.5 }}
                    onClick={() => void openAttemptReview(item.attemptId, item.status === 'completed' ? 'results' : 'taking')}
                  >
                    {item.status === 'completed' ? 'View Results' : 'Resume'}
                  </button>
                  {item.status === 'completed' && (
                    <button
                      type="button"
                      className="button secondary"
                      style={{ padding: '5px 10px', fontSize: 11.5 }}
                      onClick={() => void startAttempt(item.quizId, false)}
                    >
                      Retake
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ marginLeft: 'auto' }}
                    onClick={() => void handleDeleteAttempt(item.attemptId)}
                    aria-label="Delete quiz result"
                    title="Delete this result"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
