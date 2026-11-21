import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatDuration } from '../lib/assets.ts';
import type { QuizAttempt, QuizDetail } from '../types.ts';

interface QuizPlayerProps {
  quizId: string;
  onExit: () => void;
  onViewLeaderboard: (quizId: string) => void;
}

export function QuizPlayer({ quizId, onExit, onViewLeaderboard }: QuizPlayerProps) {
  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const [gradedResult, setGradedResult] = useState<{
    attempt: QuizAttempt;
    quizRank: number | null;
    totalEntries: number;
  } | null>(null);

  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setGradedResult(null);
    setCurrentIndex(0);
    setElapsedSeconds(0);
    autoSubmittedRef.current = false;

    api
      .getQuiz(quizId, 'play')
      .then((detail) => {
        if (!active) return;
        setQuiz(detail);
        setAnswers(detail.questions.map(() => null));
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load quiz.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [quizId]);

  useEffect(() => {
    if (!quiz || gradedResult) return;
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [quiz, gradedResult]);

  async function handleSubmitQuiz(forceElapsed?: number) {
    if (!quiz || submitting || gradedResult) return;
    setSubmitting(true);
    setError(null);
    try {
      const timeUsed = Math.max(1, forceElapsed ?? elapsedSeconds);
      const res = await api.submitAttempt(quiz.id, answers, timeUsed);
      setGradedResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to grade quiz.');
    } finally {
      setSubmitting(false);
    }
  }

  // Auto-submit when timer expires
  useEffect(() => {
    if (!quiz || gradedResult || autoSubmittedRef.current) return;
    const limitSeconds = quiz.timeLimitMinutes * 60;
    if (elapsedSeconds >= limitSeconds) {
      autoSubmittedRef.current = true;
      handleSubmitQuiz(limitSeconds);
    }
  }, [elapsedSeconds, quiz, gradedResult]);

  // Keyboard navigation during active quiz
  useEffect(() => {
    if (!quiz || gradedResult) return;
    const activeQuestion = quiz.questions[currentIndex];
    if (!activeQuestion) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= activeQuestion.options.length) {
        selectAnswer(currentIndex, num - 1);
      } else if (e.key === 'ArrowRight' && currentIndex < quiz!.questions.length - 1) {
        setCurrentIndex((prev) => prev + 1);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        setCurrentIndex((prev) => prev - 1);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quiz, currentIndex, gradedResult]);

  function selectAnswer(questionIdx: number, optionIdx: number) {
    setAnswers((prev) =>
      prev.map((val, idx) => (idx === questionIdx ? optionIdx : val))
    );
  }

  function handleRetake() {
    if (!quiz) return;
    setAnswers(quiz.questions.map(() => null));
    setCurrentIndex(0);
    setElapsedSeconds(0);
    setGradedResult(null);
    autoSubmittedRef.current = false;
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-600">
        Preparing quiz session...
      </div>
    );
  }

  if (error && !quiz) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        <p>{error}</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-4 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-slate-800 border border-slate-200"
        >
          Back to Quizzes
        </button>
      </div>
    );
  }

  if (!quiz) return null;

  // Graded Results View
  if (gradedResult) {
    const { attempt, quizRank, totalEntries } = gradedResult;
    const passed = attempt.percentage >= 70;

    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Quizzes</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleRetake}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retake Quiz</span>
            </button>
            <button
              type="button"
              onClick={() => onViewLeaderboard(quiz.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
              <span>View Quiz Leaderboard</span>
            </button>
          </div>
        </div>

        {/* Score Summary Strip */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <span>{quiz.subject}</span>
                <span aria-hidden="true">·</span>
                <span>Automatically Graded</span>
              </div>
              <h1 className="font-display text-3xl font-bold text-slate-900">
                {quiz.title}
              </h1>
              <p className="text-sm text-slate-600">
                {passed
                  ? 'Strong performance — your score and completion time are recorded on the leaderboard.'
                  : 'Review the itemized explanations below and retake the quiz anytime to improve your ranking.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:shrink-0">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="text-xs text-slate-500">Score</div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
                  {attempt.score}/{attempt.maxScore}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="text-xs text-slate-500">Accuracy</div>
                <div
                  className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                    passed ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {attempt.percentage}%
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="text-xs text-slate-500">Time Used</div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
                  {formatDuration(attempt.timeTakenSeconds)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="text-xs text-slate-500">Quiz Rank</div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-blue-700">
                  {quizRank ? `#${quizRank}` : '—'}
                  {quizRank && totalEntries > 0 && (
                    <span className="text-xs font-normal text-slate-500">
                      /{totalEntries}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Itemized Answer Breakdown */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900">
            Answer Breakdown ({attempt.correctCount} of {attempt.totalQuestions} correct)
          </h2>

          <div className="space-y-4">
            {attempt.results?.map((item, idx) => (
              <article
                key={item.questionId}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
                      Question {String(idx + 1).padStart(2, '0')} · {item.earnedPoints}/
                      {item.maxPoints} pts
                    </span>
                    <h3 className="text-base font-semibold text-slate-900">
                      {item.prompt}
                    </h3>
                  </div>

                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                      item.isCorrect ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {item.isCorrect ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Correct</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Incorrect</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {item.options.map((opt, optIdx) => {
                    const isSelected = item.selectedIndex === optIdx;
                    const isAnswer = item.correctIndex === optIdx;
                    const letter = String.fromCharCode(65 + optIdx);

                    let stateClass = 'border-slate-200 bg-white text-slate-700';
                    let stateLabel = '';
                    if (isAnswer) {
                      stateClass = 'border-emerald-600 bg-emerald-50 text-emerald-900';
                      stateLabel = 'Correct Answer';
                    } else if (isSelected && !isAnswer) {
                      stateClass = 'border-red-500 bg-red-50 text-red-900';
                      stateLabel = 'Your Choice';
                    }

                    return (
                      <div
                        key={optIdx}
                        className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm ${stateClass}`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-semibold">{letter}.</span>
                          <span>{opt}</span>
                        </div>
                        {stateLabel && (
                          <span className="shrink-0 text-xs font-semibold">
                            {stateLabel}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {item.explanation && (
                  <p className="border-t border-slate-100 pt-3 text-sm leading-relaxed text-slate-600">
                    <span className="font-semibold text-slate-800">Explanation: </span>
                    {item.explanation}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // Active Quiz Session View
  const currentQuestion = quiz.questions[currentIndex];
  const answeredCount = answers.filter((a) => a !== null).length;
  const remainingSeconds = Math.max(0, quiz.timeLimitMinutes * 60 - elapsedSeconds);
  const progressPercent = Math.round(
    ((currentIndex + 1) / quiz.questions.length) * 100
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <button
            type="button"
            onClick={onExit}
            className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Exit Quiz</span>
          </button>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {quiz.title}
          </h1>
        </div>

        <div className="flex items-center gap-5">
          <div className="text-right text-xs text-slate-500">
            <div>Answered</div>
            <div className="font-mono text-sm font-semibold tabular-nums text-slate-900">
              {answeredCount}/{quiz.questions.length}
            </div>
          </div>

          <div
            className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 font-mono text-sm font-semibold tabular-nums ${
              remainingSeconds <= 60
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-slate-200 bg-white text-slate-900'
            }`}
          >
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>{formatDuration(remainingSeconds)}</span>
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-mono tabular-nums">
            Question {currentIndex + 1} of {quiz.questions.length}
          </span>
          <span className="font-mono tabular-nums">
            {currentQuestion.points} pts · {progressPercent}% through
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full bg-blue-600 transition-transform duration-200 origin-left"
            style={{ transform: `scaleX(${(currentIndex + 1) / quiz.questions.length})` }}
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Question Card */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6 lg:col-span-9">
          <h2 className="font-display text-xl font-semibold leading-snug text-slate-900 sm:text-2xl">
            {currentQuestion.prompt}
          </h2>

          <div className="space-y-3" role="radiogroup" aria-label="Answer options">
            {currentQuestion.options.map((opt, optIdx) => {
              const selected = answers[currentIndex] === optIdx;
              const letter = String.fromCharCode(65 + optIdx);

              return (
                <button
                  key={optIdx}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => selectAnswer(currentIndex, optIdx)}
                  className={`flex w-full items-center justify-between gap-4 rounded-xl border px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                    selected
                      ? 'border-blue-600 bg-blue-50 text-blue-950'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold ${
                        selected
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {letter}
                    </span>
                    <span className="text-sm sm:text-base font-medium">{opt}</span>
                  </div>
                  <span className="hidden sm:inline font-mono text-xs text-slate-400">
                    Press {optIdx + 1}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((prev) => prev - 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Previous</span>
            </button>

            <div className="flex items-center gap-3">
              {currentIndex < quiz.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((prev) => prev + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
                >
                  <span>Next Question</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitQuiz()}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{submitting ? 'Grading...' : 'Submit & Grade Quiz'}</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Question Stepper Sidebar */}
        <aside className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 lg:col-span-3">
          <h3 className="text-xs font-semibold text-slate-700">Question Map</h3>
          <div className="grid grid-cols-5 gap-2">
            {quiz.questions.map((q, idx) => {
              const isCurrent = idx === currentIndex;
              const isAnswered = answers[idx] !== null;

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  aria-label={`Jump to question ${idx + 1}`}
                  className={`h-9 rounded-lg border font-mono text-xs font-semibold tabular-nums transition-colors ${
                    isCurrent
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : isAnswered
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmitQuiz()}
            className="w-full rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50 transition-colors"
          >
            {submitting
              ? 'Grading...'
              : `Finish Early (${answeredCount}/${quiz.questions.length})`}
          </button>
        </aside>
      </div>
    </div>
  );
}
