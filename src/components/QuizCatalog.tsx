import { useEffect, useState } from 'react';
import {
  BookOpen,
  Edit3,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { SUBJECT_BANNERS, SUBJECT_LIST } from '../lib/assets.ts';
import type { QuizSummary, User } from '../types.ts';

interface QuizCatalogProps {
  user: User;
  onStartQuiz: (quizId: string) => void;
  onCreateQuiz: () => void;
  onEditQuiz: (quizId: string) => void;
}

export function QuizCatalog({
  user,
  onStartQuiz,
  onCreateQuiz,
  onEditQuiz,
}: QuizCatalogProps) {
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subject, setSubject] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  async function loadQuizzes() {
    setLoading(true);
    setError(null);
    try {
      const list = await api.listQuizzes({
        subject,
        search: search.trim() || undefined,
        mine: mineOnly,
      });
      setQuizzes(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load quizzes.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      loadQuizzes();
    }, 120);
    return () => clearTimeout(timer);
  }, [subject, search, mineOnly]);

  async function handleDelete(quizId: string) {
    setDeletingId(quizId);
    try {
      await api.deleteQuiz(quizId);
      setQuizzes((prev) => prev.filter((q) => q.id !== quizId));
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete quiz.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 text-balance">
            Interactive Quizzes
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Select a quiz to test your knowledge with instant scoring, or create a new
            multiple-choice quiz for your class.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateQuiz}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Create Quiz</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-6">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {['All', ...SUBJECT_LIST].map((subj) => {
            const active = subject === subj;
            return (
              <button
                key={subj}
                type="button"
                onClick={() => setSubject(subj)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {subj}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
            <button
              type="button"
              onClick={() => setMineOnly(false)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                !mineOnly
                  ? 'bg-white text-slate-900 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Quizzes
            </button>
            <button
              type="button"
              onClick={() => setMineOnly(true)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                mineOnly
                  ? 'bg-white text-slate-900 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Created by Me
            </button>
          </div>

          <div className="relative min-w-[260px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search quizzes or authors..."
              aria-label="Search quizzes"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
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

      {/* Quiz Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <div className="aspect-video w-full bg-slate-100 animate-pulse" />
              <div className="space-y-3 p-5">
                <div className="h-4 w-2/3 rounded bg-slate-100 animate-pulse" />
                <div className="h-5 w-4/5 rounded bg-slate-100 animate-pulse" />
                <div className="h-4 w-full rounded bg-slate-100 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : quizzes.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <BookOpen className="h-10 w-10 text-slate-400" aria-hidden="true" />
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
            No matching quizzes found
          </h2>
          <p className="mt-1 max-w-md text-sm text-slate-600">
            {mineOnly
              ? 'You have not created any quizzes yet. Build your first interactive multiple-choice quiz in minutes.'
              : 'Try adjusting your subject filter or search terms, or create a brand-new quiz.'}
          </p>
          <button
            type="button"
            onClick={onCreateQuiz}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create New Quiz</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {quizzes.map((quiz) => {
            const isAuthor = quiz.authorId === user.id;
            const bannerUrl = SUBJECT_BANNERS[quiz.subject];
            const imgBroken = brokenImages[quiz.id];

            return (
              <article
                key={quiz.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300"
              >
                <div className="relative aspect-video w-full overflow-hidden border-b border-slate-100 bg-slate-100">
                  {!imgBroken ? (
                    <img
                      src={bannerUrl}
                      alt={`${quiz.subject} vector illustration for ${quiz.title}`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [quiz.id]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 p-4 text-center">
                      <BookOpen className="h-8 w-8 text-blue-600" aria-hidden="true" />
                      <span className="mt-2 text-xs font-medium text-slate-600">
                        {quiz.subject}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-medium text-blue-700">{quiz.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {quiz.questionCount}{' '}
                        {quiz.questionCount === 1 ? 'question' : 'questions'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{quiz.timeLimitMinutes} min</span>
                      {!quiz.published && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-amber-700">Draft</span>
                        </>
                      )}
                    </div>

                    <h2 className="mt-2 font-display text-lg font-bold leading-snug text-slate-900">
                      {quiz.title}
                    </h2>

                    <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
                      {quiz.description || 'Interactive multiple-choice assessment.'}
                    </p>
                  </div>

                  <div className="mt-5 space-y-4 border-t border-slate-100 pt-4">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="truncate">
                        By {quiz.authorName} ({quiz.authorRole})
                      </span>
                      <span className="shrink-0 tabular-nums font-mono">
                        {quiz.attemptCount > 0
                          ? `Avg ${quiz.averagePercentage}% · ${quiz.attemptCount} runs`
                          : `${quiz.totalPoints} pts`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onStartQuiz(quiz.id)}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Start Quiz</span>
                      </button>

                      {isAuthor && (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditQuiz(quiz.id)}
                            aria-label={`Edit ${quiz.title}`}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>

                          {confirmDeleteId === quiz.id ? (
                            <button
                              type="button"
                              disabled={deletingId === quiz.id}
                              onClick={() => handleDelete(quiz.id)}
                              className="inline-flex items-center justify-center rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                            >
                              {deletingId === quiz.id ? 'Deleting...' : 'Confirm'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(quiz.id)}
                              aria-label={`Delete ${quiz.title}`}
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
