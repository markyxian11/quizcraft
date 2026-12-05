import type {
  AnalyticsOverview,
  GeneratedQuizDraft,
  LeaderboardEntry,
  QuizAttempt,
  QuizDetail,
  QuizSubject,
  QuizSummary,
  User,
  UserRole,
} from '../types.ts';

let memoryToken: string | null = null;

export function getStoredToken(): string | null {
  return memoryToken;
}

export function setStoredToken(token: string | null): void {
  memoryToken = token;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'QuizCraft');
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof payload?.error === 'string'
        ? payload.error
        : `Request failed with status ${response.status}`;
    throw new Error(message);
  }
  return payload as T;
}

export const api = {
  async getMe(): Promise<User | null> {
    const res = await request<{ user: User | null }>('/api/auth/me');
    return res.user;
  },

  async login(email: string, password: string): Promise<User> {
    const res = await request<{ user: User; token?: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.token) setStoredToken(res.token);
    return res.user;
  },

  async loginDemo(demoRole: UserRole): Promise<User> {
    const res = await request<{ user: User; token?: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ demoRole }),
    });
    if (res.token) setStoredToken(res.token);
    return res.user;
  },

  async register(input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }): Promise<User> {
    const res = await request<{ user: User; token?: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    if (res.token) setStoredToken(res.token);
    return res.user;
  },

  async logout(): Promise<void> {
    await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    setStoredToken(null);
  },

  async updateProfile(input: {
    name: string;
    email: string;
    currentPassword?: string;
    newPassword?: string;
  }): Promise<User> {
    const res = await request<{ user: User }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    return res.user;
  },

  async deleteAccount(): Promise<void> {
    await request<{ ok: boolean }>('/api/auth/profile', {
      method: 'DELETE',
    });
    setStoredToken(null);
  },

  async listQuizzes(params?: {
    subject?: string;
    search?: string;
    mine?: boolean;
  }): Promise<QuizSummary[]> {
    const qs = new URLSearchParams();
    if (params?.subject && params.subject !== 'All') qs.set('subject', params.subject);
    if (params?.search) qs.set('search', params.search);
    if (params?.mine) qs.set('mine', 'true');
    const queryStr = qs.toString();
    const res = await request<{ quizzes: QuizSummary[] }>(
      `/api/quizzes${queryStr ? `?${queryStr}` : ''}`
    );
    return res.quizzes;
  },

  async getQuiz(id: string, mode: 'play' | 'edit' = 'play'): Promise<QuizDetail> {
    const res = await request<{ quiz: QuizDetail }>(`/api/quizzes/${id}?mode=${mode}`);
    return res.quiz;
  },

  async generateQuizFromFile(input: {
    fileName: string;
    mimeType: string;
    base64Data: string;
    requestedCount?: number | null;
    preferredSubject?: QuizSubject | '';
  }): Promise<GeneratedQuizDraft> {
    const res = await request<{ draft: GeneratedQuizDraft }>(
      '/api/quizzes/generate-from-file',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.draft;
  },

  async createQuiz(input: {
    title: string;
    description: string;
    subject: QuizSubject;
    timeLimitMinutes: number;
    published: boolean;
    questions: {
      prompt: string;
      options: string[];
      correctIndex: number;
      points: number;
      explanation: string;
    }[];
  }): Promise<QuizSummary> {
    const res = await request<{ quiz: QuizSummary }>('/api/quizzes', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.quiz;
  },

  async updateQuiz(
    id: string,
    input: {
      title: string;
      description: string;
      subject: QuizSubject;
      timeLimitMinutes: number;
      published: boolean;
      questions: {
        id?: string;
        prompt: string;
        options: string[];
        correctIndex: number;
        points: number;
        explanation: string;
      }[];
    }
  ): Promise<QuizSummary> {
    const res = await request<{ quiz: QuizSummary }>(`/api/quizzes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    return res.quiz;
  },

  async deleteQuiz(id: string): Promise<void> {
    await request<{ ok: boolean }>(`/api/quizzes/${id}`, { method: 'DELETE' });
  },

  async submitAttempt(
    quizId: string,
    answers: (number | null)[],
    timeTakenSeconds: number
  ): Promise<{ attempt: QuizAttempt; quizRank: number | null; totalEntries: number }> {
    return request<{
      attempt: QuizAttempt;
      quizRank: number | null;
      totalEntries: number;
    }>(`/api/quizzes/${quizId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers, timeTakenSeconds }),
    });
  },

  async getAttempt(id: string): Promise<QuizAttempt> {
    const res = await request<{ attempt: QuizAttempt }>(`/api/attempts/${id}`);
    return res.attempt;
  },

  async getLeaderboard(params?: {
    quizId?: string;
    role?: string;
  }): Promise<{
    entries: LeaderboardEntry[];
    quizzes: { id: string; title: string; subject: QuizSubject }[];
  }> {
    const qs = new URLSearchParams();
    if (params?.quizId) qs.set('quizId', params.quizId);
    if (params?.role) qs.set('role', params.role);
    const queryStr = qs.toString();
    return request<{
      entries: LeaderboardEntry[];
      quizzes: { id: string; title: string; subject: QuizSubject }[];
    }>(`/api/leaderboard${queryStr ? `?${queryStr}` : ''}`);
  },

  async getAnalytics(params?: {
    scope?: 'personal' | 'class';
    quizId?: string;
  }): Promise<AnalyticsOverview> {
    const qs = new URLSearchParams();
    if (params?.scope) qs.set('scope', params.scope);
    if (params?.quizId) qs.set('quizId', params.quizId);
    const queryStr = qs.toString();
    const res = await request<{ analytics: AnalyticsOverview }>(
      `/api/analytics${queryStr ? `?${queryStr}` : ''}`
    );
    return res.analytics;
  },
};
