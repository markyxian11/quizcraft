import { useEffect, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { LeaderboardView } from './components/LeaderboardView.tsx';
import { ProfileModal } from './components/ProfileModal.tsx';
import { QuizBuilder } from './components/QuizBuilder.tsx';
import { QuizCatalog } from './components/QuizCatalog.tsx';
import { QuizPlayer } from './components/QuizPlayer.tsx';
import { TopBar, type AppView } from './components/TopBar.tsx';
import { api } from './lib/api.ts';
import type { User } from './types.ts';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeView, setActiveView] = useState<AppView>('quizzes');
  const [playingQuizId, setPlayingQuizId] = useState<string | null>(null);
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [leaderboardQuizId, setLeaderboardQuizId] = useState<string | undefined>(
    undefined
  );

  useEffect(() => {
    let active = true;
    api
      .getMe()
      .then((currentUser) => {
        if (active) setUser(currentUser);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await api.logout();
    setUser(null);
    setPlayingQuizId(null);
    setEditingQuizId(null);
    setProfileOpen(false);
    setActiveView('quizzes');
  }

  function handleNavigate(view: AppView) {
    setPlayingQuizId(null);
    setEditingQuizId(null);
    if (view !== 'leaderboard') {
      setLeaderboardQuizId(undefined);
    }
    setActiveView(view);
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading QuizCraft...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onAuthenticated={(loggedInUser) => {
          setUser(loggedInUser);
          setActiveView('quizzes');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <TopBar
        user={user}
        activeView={activeView}
        onNavigate={handleNavigate}
        onOpenProfile={() => setProfileOpen(true)}
        onLogout={handleLogout}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8 sm:py-10">
        {playingQuizId ? (
          <QuizPlayer
            quizId={playingQuizId}
            onExit={() => {
              setPlayingQuizId(null);
              setActiveView('quizzes');
            }}
            onViewLeaderboard={(quizId) => {
              setPlayingQuizId(null);
              setLeaderboardQuizId(quizId);
              setActiveView('leaderboard');
            }}
          />
        ) : activeView === 'create' || editingQuizId ? (
          <QuizBuilder
            editQuizId={editingQuizId}
            onCancel={() => {
              setEditingQuizId(null);
              setActiveView('quizzes');
            }}
            onSaved={() => {
              setEditingQuizId(null);
              setActiveView('quizzes');
            }}
          />
        ) : activeView === 'leaderboard' ? (
          <LeaderboardView user={user} initialQuizId={leaderboardQuizId} />
        ) : activeView === 'analytics' ? (
          <AnalyticsView
            user={user}
            onStartQuiz={(quizId) => {
              setPlayingQuizId(quizId);
            }}
          />
        ) : (
          <QuizCatalog
            user={user}
            onStartQuiz={(quizId) => setPlayingQuizId(quizId)}
            onCreateQuiz={() => {
              setEditingQuizId(null);
              setActiveView('create');
            }}
            onEditQuiz={(quizId) => {
              setEditingQuizId(quizId);
              setActiveView('create');
            }}
          />
        )}
      </main>

      {profileOpen && (
        <ProfileModal
          user={user}
          onClose={() => setProfileOpen(false)}
          onUpdated={(updatedUser) => setUser(updatedUser)}
          onDeleted={() => {
            setUser(null);
            setPlayingQuizId(null);
            setEditingQuizId(null);
            setProfileOpen(false);
            setActiveView('quizzes');
          }}
        />
      )}
    </div>
  );
}
