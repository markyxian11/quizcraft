import { useEffect, useState } from 'react';
import { Award, Clock, Trophy } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatDuration, formatShortDate } from '../lib/assets.ts';
import type { LeaderboardEntry, QuizSubject, User } from '../types.ts';

interface LeaderboardViewProps {
  user: User;
  initialQuizId?: string;
}

export function LeaderboardView({ user, initialQuizId }: LeaderboardViewProps) {
  const [selectedQuizId, setSelectedQuizId] = useState(initialQuizId || 'all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'student' | 'teacher'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [quizzes, setQuizzes] = useState<
    { id: string; title: string; subject: QuizSubject }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialQuizId) {
      setSelectedQuizId(initialQuizId);
    }
  }, [initialQuizId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getLeaderboard({ quizId: selectedQuizId, role: roleFilter })
      .then((res) => {
        if (!active) return;
        setEntries(res.entries);
        setQuizzes(res.quizzes);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load leaderboard.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedQuizId, roleFilter]);

  const topThree = entries.slice(0, 3);
  const userEntry = entries.find((e) => e.userId === user.id);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Leaderboards
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Ranked by best points earned across quizzes, average accuracy, and fastest
            completion speed.
          </p>
        </div>

        {userEntry && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900">
            Your current standing:{' '}
            <span className="font-mono font-bold tabular-nums">
              #{userEntry.rank}
            </span>{' '}
            ·{' '}
            <span className="font-mono font-semibold tabular-nums">
              {userEntry.totalPoints} pts
            </span>{' '}
            ({userEntry.averagePercentage}% avg)
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <label
            htmlFor="lb-quiz-select"
            className="text-xs font-semibold text-slate-700 whitespace-nowrap"
          >
            Scope
          </label>
          <select
            id="lb-quiz-select"
            value={selectedQuizId}
            onChange={(e) => setSelectedQuizId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          >
            <option value="all">Global Rankings (All Quizzes)</option>
            {quizzes.map((q) => (
              <option key={q.id} value={q.id}>
                {q.title} ({q.subject})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto">
          {(['all', 'student', 'teacher'] as const).map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => setRoleFilter(role)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                roleFilter === role
                  ? 'bg-white text-slate-900 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {role === 'all' ? 'All Participants' : `${role}s`}
            </button>
          ))}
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

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          Loading rankings...
        </div>
      ) : entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <Trophy className="h-10 w-10 text-slate-400" aria-hidden="true" />
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
            No leaderboard entries yet
          </h2>
          <p className="mt-1 max-w-md text-sm text-slate-600">
            Complete a quiz to record the first verified score on this leaderboard.
          </p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {topThree.map((entry) => {
              const isMe = entry.userId === user.id;
              return (
                <div
                  key={entry.userId}
                  className={`rounded-xl border p-5 ${
                    entry.rank === 1
                      ? 'border-blue-300 bg-white'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-bold tabular-nums text-blue-700">
                      Rank #{entry.rank}
                    </span>
                    <Award
                      className={`h-5 w-5 ${
                        entry.rank === 1
                          ? 'text-amber-500'
                          : entry.rank === 2
                            ? 'text-slate-400'
                            : 'text-amber-700'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="mt-3">
                    <div className="font-display text-lg font-bold text-slate-900 truncate">
                      {entry.userName} {isMe ? '(You)' : ''}
                    </div>
                    <div className="text-xs capitalize text-slate-500">
                      {entry.userRole} · {entry.quizzesCompleted}{' '}
                      {entry.quizzesCompleted === 1 ? 'quiz' : 'quizzes'}
                    </div>
                  </div>
                  <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3">
                    <div>
                      <span className="font-mono text-2xl font-bold tabular-nums text-slate-900">
                        {entry.totalPoints}
                      </span>
                      <span className="ml-1 text-xs text-slate-500">pts</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-600">
                      <span>{entry.averagePercentage}%</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        {formatDuration(entry.fastestTimeSeconds)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Full Rankings Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3.5">Rank</th>
                    <th className="px-5 py-3.5">Participant</th>
                    <th className="px-5 py-3.5">Role</th>
                    <th className="px-5 py-3.5 text-right">Quizzes</th>
                    <th className="px-5 py-3.5 text-right">Avg Accuracy</th>
                    <th className="px-5 py-3.5 text-right">Fastest Time</th>
                    <th className="px-5 py-3.5 text-right">Last Active</th>
                    <th className="px-5 py-3.5 text-right">Total Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {entries.map((entry) => {
                    const isMe = entry.userId === user.id;
                    return (
                      <tr
                        key={entry.userId}
                        className={
                          isMe ? 'bg-blue-50/60 font-medium' : 'hover:bg-slate-50/70'
                        }
                      >
                        <td className="px-5 py-3.5 font-mono font-semibold tabular-nums text-slate-900">
                          #{entry.rank}
                        </td>
                        <td className="px-5 py-3.5 text-slate-900">
                          {entry.userName}{' '}
                          {isMe && (
                            <span className="ml-1 text-xs font-semibold text-blue-700">
                              (You)
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 capitalize text-slate-600">
                          {entry.userRole}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-700">
                          {entry.quizzesCompleted}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-900">
                          {entry.averagePercentage}%
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-600">
                          {formatDuration(entry.fastestTimeSeconds)}
                        </td>
                        <td className="px-5 py-3.5 text-right text-xs text-slate-500 whitespace-nowrap">
                          {formatShortDate(entry.lastActiveAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono font-bold tabular-nums text-blue-700">
                          {entry.totalPoints} pts
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
