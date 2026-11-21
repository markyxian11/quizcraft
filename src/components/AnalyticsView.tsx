import { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Eye,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatDuration, formatShortDate } from '../lib/assets.ts';
import type { AnalyticsOverview, QuizAttempt, User } from '../types.ts';

interface AnalyticsViewProps {
  user: User;
  onStartQuiz: (quizId: string) => void;
}

export function AnalyticsView({ user, onStartQuiz }: AnalyticsViewProps) {
  const [scope, setScope] = useState<'personal' | 'class'>(
    user.role === 'teacher' ? 'class' : 'personal'
  );
  const [selectedQuizId, setSelectedQuizId] = useState<string>('');
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const [reviewAttempt, setReviewAttempt] = useState<QuizAttempt | null>(null);
  const [loadingReview, setLoadingReview] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getAnalytics({
        scope,
        quizId: selectedQuizId || undefined,
      })
      .then((res) => {
        if (!active) return;
        setData(res);
        if (!selectedQuizId && res.quizItemAnalysis) {
          setSelectedQuizId(res.quizItemAnalysis.quizId);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load analytics.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [scope, selectedQuizId]);

  async function openReview(attemptId: string) {
    setLoadingReview(true);
    try {
      const fullAttempt = await api.getAttempt(attemptId);
      setReviewAttempt(fullAttempt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open attempt review.');
    } finally {
      setLoadingReview(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Performance Analytics
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Track score progression, subject mastery, and question-level response
            distributions.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setScope('personal')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              scope === 'personal'
                ? 'bg-white text-slate-900 shadow-sm font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            My Performance
          </button>
          <button
            type="button"
            onClick={() => setScope('class')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              scope === 'class'
                ? 'bg-white text-slate-900 shadow-sm font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Class &amp; Platform
          </button>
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

      {loading || !data ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          Computing performance metrics...
        </div>
      ) : (
        <>
          {/* 4-column KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">
                {scope === 'personal' ? 'Quizzes Completed' : 'Total Attempts'}
              </div>
              <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-slate-900">
                {data.totalAttempts}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                Across {data.quizzesTaken}{' '}
                {data.quizzesTaken === 1 ? 'unique quiz' : 'unique quizzes'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Average Score</div>
              <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-blue-700">
                {data.averagePercentage}%
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Mean accuracy across attempts
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Best Score</div>
              <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-emerald-700">
                {data.bestPercentage}%
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Highest recorded assessment
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">
                Total Points Earned
              </div>
              <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-slate-900">
                {data.totalPointsEarned}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                {data.quizzesCreated}{' '}
                {data.quizzesCreated === 1 ? 'quiz' : 'quizzes'} authored by you
              </div>
            </div>
          </div>

          {data.totalAttempts === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
              <BarChart3 className="h-10 w-10 text-slate-400" aria-hidden="true" />
              <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
                No personal quiz attempts recorded yet
              </h2>
              <p className="mt-1 max-w-md text-sm text-slate-600">
                Take your first quiz to see your score progression curve and subject
                mastery metrics, or switch to Class &amp; Platform analytics above.
              </p>
              {data.availableQuizzes[0] && (
                <button
                  type="button"
                  onClick={() => onStartQuiz(data.availableQuizzes[0].id)}
                  className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
                >
                  Start {data.availableQuizzes[0].title}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Score Progression Chart */}
              <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Score Progression
                    </h2>
                    <p className="text-xs text-slate-500">
                      Accuracy percentage across the last {data.scoreTrend.length}{' '}
                      submissions
                    </p>
                  </div>
                  {hoveredIndex !== null && data.scoreTrend[hoveredIndex] && (
                    <div className="text-right text-xs">
                      <div className="font-semibold text-slate-900 truncate max-w-[200px]">
                        {data.scoreTrend[hoveredIndex].quizTitle}
                      </div>
                      <div className="font-mono tabular-nums text-blue-700">
                        {data.scoreTrend[hoveredIndex].percentage}% ·{' '}
                        {data.scoreTrend[hoveredIndex].userName}
                      </div>
                    </div>
                  )}
                </div>

                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox="0 0 600 220"
                    className="h-56 w-full min-w-[420px]"
                    role="img"
                    aria-label="Score progression line chart"
                  >
                    {/* Horizontal grid lines */}
                    {[0, 25, 50, 75, 100].map((tick) => {
                      const y = 185 - (tick / 100) * 155;
                      return (
                        <g key={tick}>
                          <line
                            x1="40"
                            y1={y}
                            x2="580"
                            y2={y}
                            stroke="#E2E8F0"
                            strokeWidth="1"
                          />
                          <text
                            x="32"
                            y={y + 4}
                            textAnchor="end"
                            className="fill-slate-400 text-[10px] font-mono"
                          >
                            {tick}%
                          </text>
                        </g>
                      );
                    })}

                    {/* Line path */}
                    {data.scoreTrend.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#2563EB"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={data.scoreTrend
                          .map((pt, i) => {
                            const x =
                              56 +
                              (i / (data.scoreTrend.length - 1)) * (580 - 72);
                            const y = 185 - (pt.percentage / 100) * 155;
                            return `${x},${y}`;
                          })
                          .join(' ')}
                      />
                    )}

                    {/* Points */}
                    {data.scoreTrend.map((pt, i) => {
                      const x =
                        data.scoreTrend.length === 1
                          ? 310
                          : 56 + (i / (data.scoreTrend.length - 1)) * (580 - 72);
                      const y = 185 - (pt.percentage / 100) * 155;
                      const isHovered = hoveredIndex === i;

                      return (
                        <g
                          key={pt.attemptId}
                          onMouseEnter={() => setHoveredIndex(i)}
                          onMouseLeave={() => setHoveredIndex(null)}
                          className="cursor-pointer"
                        >
                          <circle
                            cx={x}
                            cy={y}
                            r={isHovered ? 6.5 : 4.5}
                            fill={pt.percentage >= 70 ? '#2563EB' : '#D97706'}
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                          <text
                            x={x}
                            y="206"
                            textAnchor="middle"
                            className="fill-slate-500 text-[10px] font-mono"
                          >
                            #{i + 1}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </section>

              {/* Subject Mastery */}
              <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 space-y-5">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Subject Mastery
                  </h2>
                  <p className="text-xs text-slate-500">
                    Average accuracy grouped by academic subject
                  </p>
                </div>

                <div className="space-y-4">
                  {data.subjectBreakdown.map((item) => (
                    <div key={item.subject} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">
                          {item.subject}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {item.averagePercentage}% · {item.attempts}{' '}
                          {item.attempts === 1 ? 'attempt' : 'attempts'}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${
                            item.averagePercentage >= 75
                              ? 'bg-emerald-600'
                              : item.averagePercentage >= 50
                                ? 'bg-blue-600'
                                : 'bg-amber-600'
                          }`}
                          style={{ width: `${item.averagePercentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* Question-by-Question Item Analysis */}
          {data.quizItemAnalysis && (
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
              <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Question-by-Question Item Analysis
                  </h2>
                  <p className="text-xs text-slate-500">
                    Inspect per-question accuracy rates and see which options
                    learners select across all recorded attempts.
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <label
                    htmlFor="item-analysis-quiz"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    Quiz
                  </label>
                  <select
                    id="item-analysis-quiz"
                    value={data.quizItemAnalysis.quizId}
                    onChange={(e) => setSelectedQuizId(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {data.availableQuizzes.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.title} ({q.attemptCount} runs)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {data.quizItemAnalysis.attemptCount === 0 ? (
                <p className="text-sm text-slate-600">
                  No attempts have been recorded for this quiz yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.quizItemAnalysis.questions.map((q) => (
                    <div key={q.questionId} className="py-5 first:pt-0 last:pb-0 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 max-w-3xl">
                          <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
                            Q{q.index}
                          </span>
                          <p className="text-sm font-semibold text-slate-900">
                            {q.prompt}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`font-mono text-sm font-bold tabular-nums ${
                              q.correctRate >= 70
                                ? 'text-emerald-700'
                                : q.correctRate >= 45
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {q.correctRate}% correct
                          </span>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {q.totalResponses} responses
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {q.options.map((opt, optIdx) => {
                          const count = q.optionCounts[optIdx] ?? 0;
                          const share =
                            q.totalResponses > 0
                              ? Math.round((count / q.totalResponses) * 100)
                              : 0;
                          const isCorrect = q.correctIndex === optIdx;
                          const letter = String.fromCharCode(65 + optIdx);

                          return (
                            <div
                              key={optIdx}
                              className={`rounded-lg border px-3 py-2 text-xs ${
                                isCorrect
                                  ? 'border-emerald-200 bg-emerald-50/70'
                                  : 'border-slate-200 bg-slate-50/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-slate-800 truncate">
                                  <span className="font-mono mr-1.5">{letter}.</span>
                                  {opt}
                                </span>
                                <span className="shrink-0 font-mono tabular-nums text-slate-600">
                                  {share}% ({count})
                                  {isCorrect && ' · Key'}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Recent Attempts Table */}
          {data.recentAttempts.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-6 py-4">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Recent Graded Attempts
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="px-5 py-3">Quiz</th>
                      <th className="px-5 py-3">Participant</th>
                      <th className="px-5 py-3 text-right">Score</th>
                      <th className="px-5 py-3 text-right">Accuracy</th>
                      <th className="px-5 py-3 text-right">Time</th>
                      <th className="px-5 py-3 text-right">Date</th>
                      <th className="px-5 py-3 text-right">Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentAttempts.map((att) => (
                      <tr key={att.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5 font-medium text-slate-900">
                          {att.quizTitle}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">
                          {att.userName}{' '}
                          <span className="text-xs capitalize text-slate-400">
                            ({att.userRole})
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-800">
                          {att.score}/{att.maxScore}
                        </td>
                        <td
                          className={`px-5 py-3.5 text-right font-mono font-semibold tabular-nums ${
                            att.percentage >= 70
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {att.percentage}%
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-600">
                          {formatDuration(att.timeTakenSeconds)}
                        </td>
                        <td className="px-5 py-3.5 text-right text-xs text-slate-500 whitespace-nowrap">
                          {formatShortDate(att.completedAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            disabled={loadingReview}
                            onClick={() => openReview(att.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      {/* Attempt Review Modal */}
      {reviewAttempt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
        >
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3
                  id="review-modal-title"
                  className="font-display text-lg font-bold text-slate-900"
                >
                  {reviewAttempt.quizTitle}
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {reviewAttempt.userName} · {reviewAttempt.score}/
                  {reviewAttempt.maxScore} pts ({reviewAttempt.percentage}%) ·{' '}
                  {formatDuration(reviewAttempt.timeTakenSeconds)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewAttempt(null)}
                aria-label="Close attempt review"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {reviewAttempt.results?.map((item, idx) => (
                <div
                  key={item.questionId}
                  className="rounded-lg border border-slate-200 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-900">
                      <span className="font-mono text-slate-500 mr-2">
                        Q{idx + 1}.
                      </span>
                      {item.prompt}
                    </p>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 text-xs font-semibold ${
                        item.isCorrect ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {item.isCorrect ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Correct</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Incorrect</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                    <div className="text-slate-600">
                      Selected:{' '}
                      <span className="font-semibold text-slate-900">
                        {item.selectedIndex !== null
                          ? item.options[item.selectedIndex]
                          : 'No answer'}
                      </span>
                    </div>
                    <div className="text-emerald-700">
                      Correct Key:{' '}
                      <span className="font-semibold">
                        {item.options[item.correctIndex]}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
