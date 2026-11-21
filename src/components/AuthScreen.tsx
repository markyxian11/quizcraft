import { useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  GraduationCap,
  Layers,
  UserCheck,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { HERO_VECTOR_PATH } from '../lib/assets.ts';
import type { User, UserRole } from '../types.ts';

interface AuthScreenProps {
  onAuthenticated: (user: User) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register({ name, email, password, role });
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(demoRole: UserRole) {
    setError(null);
    setLoading(true);
    try {
      const user = await api.loginDemo(demoRole);
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <svg
              width="28"
              height="28"
              viewBox="0 0 28 28"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="28" height="28" rx="7" fill="#2563EB" />
              <path
                d="M8.5 14.5L12.2 18.2L19.8 10.2"
                stroke="#FFFFFF"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="font-display text-xl font-bold tracking-tight text-slate-900">
              QuizCraft
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-6 text-sm text-slate-600">
            <span className="whitespace-nowrap">Quiz Studio</span>
            <span className="whitespace-nowrap">Auto-Grading</span>
            <span className="whitespace-nowrap">Leaderboards</span>
            <span className="whitespace-nowrap">Analytics</span>
          </div>
          <button
            type="button"
            onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            {mode === 'login' ? 'Create Account' : 'Sign In'}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-10 lg:py-14">
        <div className="grid w-full grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          {/* Left column: Hero & editorial illustration */}
          <section className="flex flex-col justify-between gap-8 lg:col-span-7">
            <div className="space-y-5">
              <p className="text-sm font-medium text-blue-600">
                Interactive Quiz Studio for Teachers &amp; Students
              </p>
              <h1 className="font-display text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl text-balance leading-[1.1]">
                Build, grade, and master interactive multiple-choice quizzes.
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-slate-600">
                QuizCraft brings classroom assessment and peer study together in one
                focused workspace—with structured question authoring, instant server-side
                scoring, competitive leaderboards, and question-level analytics.
              </p>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              {!imgFailed ? (
                <img
                  src={HERO_VECTOR_PATH}
                  alt="Illustration of teachers and students collaborating on interactive multiple-choice quizzes and analytics charts"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="aspect-[4/3] w-full max-h-[340px] object-cover"
                />
              ) : (
                <div className="flex aspect-[4/3] max-h-[340px] w-full flex-col items-center justify-center gap-3 bg-slate-100 p-8 text-center">
                  <Layers className="h-10 w-10 text-blue-600" aria-hidden="true" />
                  <p className="font-display text-lg font-semibold text-slate-800">
                    Interactive Quiz Workspace
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-6 border-t border-slate-200 pt-6 sm:grid-cols-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>Automatic Scoring</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Instant grading with itemized answer explanations on submission.
                </p>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Award className="h-4 w-4 text-blue-600 shrink-0" aria-hidden="true" />
                  <span>Live Leaderboards</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Ranked by total points, accuracy, and completion time per quiz.
                </p>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <BarChart3 className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                  <span>Item Analytics</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Track subject mastery and per-question distractor trends.
                </p>
              </div>
            </div>
          </section>

          {/* Right column: Sign In / Sign Up card */}
          <section className="flex flex-col justify-center lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-7 sm:p-8">
              <div className="mb-6 flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <div className="mb-5">
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  {mode === 'login' ? 'Welcome back' : 'Join QuizCraft'}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {mode === 'login'
                    ? 'Sign in to create quizzes, compete on leaderboards, and view analytics.'
                    : 'Register as a teacher or student to start building interactive quizzes.'}
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <>
                    <div>
                      <label
                        htmlFor="auth-name"
                        className="mb-1.5 block text-xs font-semibold text-slate-700"
                      >
                        Full Name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g., Jordan Rivera"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                      />
                    </div>

                    <div>
                      <span className="mb-1.5 block text-xs font-semibold text-slate-700">
                        Account Role
                      </span>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setRole('student')}
                          className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                            role === 'student'
                              ? 'border-blue-600 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Student</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRole('teacher')}
                          className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                            role === 'teacher'
                              ? 'border-blue-600 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Teacher</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@school.edu"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  <span>
                    {loading
                      ? 'Please wait...'
                      : mode === 'login'
                        ? 'Sign In to QuizCraft'
                        : 'Create Account'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>

              <div className="mt-6 border-t border-slate-200 pt-5">
                <p className="mb-3 text-xs font-medium text-slate-500">
                  Instant demo access (preloaded with quizzes and attempts):
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleDemoLogin('teacher')}
                    className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    <UserCheck className="h-3.5 w-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                    <span>Demo Teacher</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleDemoLogin('student')}
                    className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    <GraduationCap
                      className="h-3.5 w-3.5 text-emerald-600 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Demo Student</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
