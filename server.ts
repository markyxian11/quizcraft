import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import mammoth from 'mammoth';
import { createServer as createViteServer } from 'vite';
import type {
  AnalyticsOverview,
  GeneratedQuizDraft,
  LeaderboardEntry,
  QuizAttempt,
  QuizDetail,
  QuizItemAnalysis,
  QuizSubject,
  QuizSummary,
  User,
  UserRole,
} from './src/types.ts';
import {
  QuizCraftStore,
  hashPassword,
  scoreQuizAnswers,
  verifyPassword,
  type StoredQuiz,
  type StoredUser,
} from './server/store.ts';

dotenv.config();

const PORT = 3000;
const SESSION_COOKIE = 'qc_session';
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const VALID_SUBJECTS: QuizSubject[] = [
  'Information Technology',
  'Networking',
  'Cybersecurity',
  'Database Systems',
  'Web Development',
  'Cloud Computing',
  'Computer Science',
  'Science',
  'Mathematics',
  'History',
  'Literature',
];

const store = new QuizCraftStore();

function sanitizeUser(user: StoredUser): User {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function signToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, iat: Date.now() }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string | undefined): string | null {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid?: string;
    };
    return decoded.uid ?? null;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

async function getRequestUser(req: express.Request): Promise<StoredUser | null> {
  const authHeader = req.headers.authorization;
  let token: string | undefined;
  let usedCookie = false;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }
  if (!token) {
    const cookies = parseCookies(req.headers.cookie);
    token = cookies[SESSION_COOKIE];
    usedCookie = Boolean(token);
  }
  if (usedCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const hasCustomHeader = Boolean(req.headers['x-requested-with']);
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    let sameOrigin = false;
    if (origin && host) {
      try {
        sameOrigin = new URL(origin).host === String(host);
      } catch {
        sameOrigin = false;
      }
    }
    if (!hasCustomHeader && !sameOrigin) {
      return null;
    }
  }
  const userId = verifyToken(token);
  if (!userId) return null;
  return (await store.findUserById(userId)) ?? null;
}

function setSessionCookie(
  req: express.Request,
  res: express.Response,
  token: string
): void {
  const isHttps =
    req.secure || req.headers['x-forwarded-proto'] === 'https';
  const maxAgeSeconds = 7 * 24 * 60 * 60;
  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: maxAgeSeconds * 1000,
    });
  }
}

function toQuizSummary(quiz: StoredQuiz, allAttempts: QuizAttempt[]): QuizSummary {
  const quizAttempts = allAttempts.filter((a) => a.quizId === quiz.id);
  const totalPoints = quiz.questions.reduce((acc, q) => acc + q.points, 0);
  const averagePercentage =
    quizAttempts.length > 0
      ? Math.round(
          quizAttempts.reduce((acc, a) => acc + a.percentage, 0) / quizAttempts.length
        )
      : 0;
  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    subject: quiz.subject,
    authorId: quiz.authorId,
    authorName: quiz.authorName,
    authorRole: quiz.authorRole,
    timeLimitMinutes: quiz.timeLimitMinutes,
    published: quiz.published,
    createdAt: quiz.createdAt,
    updatedAt: quiz.updatedAt,
    questionCount: quiz.questions.length,
    totalPoints,
    attemptCount: quizAttempts.length,
    averagePercentage,
  };
}

async function buildQuizLeaderboard(
  quizId: string,
  roleFilter: string
): Promise<LeaderboardEntry[]> {
  const allAttempts = await store.getAttempts();
  const attempts = allAttempts.filter((a) => {
    if (a.quizId !== quizId) return false;
    if (roleFilter === 'student' || roleFilter === 'teacher') {
      return a.userRole === roleFilter;
    }
    return true;
  });

  // Best attempt per user on this quiz
  const bestByUser = new Map<string, QuizAttempt>();
  for (const attempt of attempts) {
    const existing = bestByUser.get(attempt.userId);
    if (
      !existing ||
      attempt.score > existing.score ||
      (attempt.score === existing.score &&
        attempt.timeTakenSeconds < existing.timeTakenSeconds)
    ) {
      bestByUser.set(attempt.userId, attempt);
    }
  }

  const sorted = Array.from(bestByUser.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.timeTakenSeconds - b.timeTakenSeconds;
  });

  return sorted.map((attempt, index) => ({
    rank: index + 1,
    userId: attempt.userId,
    userName: attempt.userName,
    userRole: attempt.userRole,
    totalPoints: attempt.score,
    maxPossiblePoints: attempt.maxScore,
    averagePercentage: attempt.percentage,
    quizzesCompleted: 1,
    fastestTimeSeconds: attempt.timeTakenSeconds,
    bestScorePercentage: attempt.percentage,
    lastActiveAt: attempt.completedAt,
  }));
}

async function buildGlobalLeaderboard(roleFilter: string): Promise<LeaderboardEntry[]> {
  const allAttempts = await store.getAttempts();
  const attempts = allAttempts.filter((a) => {
    if (roleFilter === 'student' || roleFilter === 'teacher') {
      return a.userRole === roleFilter;
    }
    return true;
  });

  // Aggregate best score per (userId, quizId) so repeating one quiz doesn't farm infinite points
  const bestPerUserQuiz = new Map<string, QuizAttempt>();
  for (const attempt of attempts) {
    const key = `${attempt.userId}::${attempt.quizId}`;
    const existing = bestPerUserQuiz.get(key);
    if (
      !existing ||
      attempt.score > existing.score ||
      (attempt.score === existing.score &&
        attempt.timeTakenSeconds < existing.timeTakenSeconds)
    ) {
      bestPerUserQuiz.set(key, attempt);
    }
  }

  const userAgg = new Map<
    string,
    {
      userId: string;
      userName: string;
      userRole: UserRole;
      totalPoints: number;
      maxPossiblePoints: number;
      sumPercentages: number;
      quizzesCompleted: number;
      fastestTimeSeconds: number;
      bestScorePercentage: number;
      lastActiveAt: string;
    }
  >();

  for (const attempt of bestPerUserQuiz.values()) {
    const current = userAgg.get(attempt.userId);
    if (!current) {
      userAgg.set(attempt.userId, {
        userId: attempt.userId,
        userName: attempt.userName,
        userRole: attempt.userRole,
        totalPoints: attempt.score,
        maxPossiblePoints: attempt.maxScore,
        sumPercentages: attempt.percentage,
        quizzesCompleted: 1,
        fastestTimeSeconds: attempt.timeTakenSeconds,
        bestScorePercentage: attempt.percentage,
        lastActiveAt: attempt.completedAt,
      });
    } else {
      current.totalPoints += attempt.score;
      current.maxPossiblePoints += attempt.maxScore;
      current.sumPercentages += attempt.percentage;
      current.quizzesCompleted += 1;
      current.fastestTimeSeconds = Math.min(
        current.fastestTimeSeconds,
        attempt.timeTakenSeconds
      );
      current.bestScorePercentage = Math.max(
        current.bestScorePercentage,
        attempt.percentage
      );
      if (attempt.completedAt > current.lastActiveAt) {
        current.lastActiveAt = attempt.completedAt;
      }
    }
  }

  const sorted = Array.from(userAgg.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    const avgA = a.sumPercentages / a.quizzesCompleted;
    const avgB = b.sumPercentages / b.quizzesCompleted;
    if (avgB !== avgA) return avgB - avgA;
    return a.fastestTimeSeconds - b.fastestTimeSeconds;
  });

  return sorted.map((entry, idx) => ({
    rank: idx + 1,
    userId: entry.userId,
    userName: entry.userName,
    userRole: entry.userRole,
    totalPoints: entry.totalPoints,
    maxPossiblePoints: entry.maxPossiblePoints,
    averagePercentage: Math.round(entry.sumPercentages / entry.quizzesCompleted),
    quizzesCompleted: entry.quizzesCompleted,
    fastestTimeSeconds: entry.fastestTimeSeconds,
    bestScorePercentage: entry.bestScorePercentage,
    lastActiveAt: entry.lastActiveAt,
  }));
}

function validateQuizPayload(body: unknown): {
  error?: string;
  data?: {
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
  };
} {
  if (!body || typeof body !== 'object') {
    return { error: 'Invalid quiz payload.' };
  }
  const b = body as Record<string, unknown>;
  const title = typeof b.title === 'string' ? b.title.trim() : '';
  const description = typeof b.description === 'string' ? b.description.trim() : '';
  const subject = typeof b.subject === 'string' ? (b.subject as QuizSubject) : 'Science';
  const timeLimitMinutes =
    typeof b.timeLimitMinutes === 'number' && Number.isFinite(b.timeLimitMinutes)
      ? Math.max(1, Math.min(120, Math.round(b.timeLimitMinutes)))
      : 10;
  const published = typeof b.published === 'boolean' ? b.published : true;

  if (title.length < 3 || title.length > 120) {
    return { error: 'Quiz title must be between 3 and 120 characters.' };
  }
  if (!VALID_SUBJECTS.includes(subject)) {
    return { error: 'Invalid quiz subject.' };
  }
  if (!Array.isArray(b.questions) || b.questions.length === 0) {
    return { error: 'Quiz must contain at least 1 multiple-choice question.' };
  }
  if (b.questions.length > 40) {
    return { error: 'Quiz cannot exceed 40 questions.' };
  }

  const questions = [];
  for (let i = 0; i < b.questions.length; i += 1) {
    const rawQ = b.questions[i] as Record<string, unknown>;
    const prompt = typeof rawQ?.prompt === 'string' ? rawQ.prompt.trim() : '';
    const rawOptions = Array.isArray(rawQ?.options) ? rawQ.options : [];
    const options = rawOptions
      .map((opt) => (typeof opt === 'string' ? opt.trim() : ''))
      .filter((opt) => opt.length > 0);
    const correctIndex =
      typeof rawQ?.correctIndex === 'number' ? rawQ.correctIndex : -1;
    const points =
      typeof rawQ?.points === 'number' && Number.isFinite(rawQ.points)
        ? Math.max(5, Math.min(100, Math.round(rawQ.points)))
        : 20;
    const explanation =
      typeof rawQ?.explanation === 'string' ? rawQ.explanation.trim() : '';

    if (prompt.length < 3) {
      return { error: `Question ${i + 1} needs a clear prompt (at least 3 characters).` };
    }
    if (options.length < 2 || options.length > 6) {
      return { error: `Question ${i + 1} must have between 2 and 6 non-empty options.` };
    }
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
      return { error: `Question ${i + 1} must specify a valid correct option.` };
    }

    questions.push({
      id: typeof rawQ.id === 'string' && rawQ.id.trim() ? rawQ.id : undefined,
      prompt,
      options,
      correctIndex,
      points,
      explanation,
    });
  }

  return {
    data: {
      title,
      description,
      subject,
      timeLimitMinutes,
      published,
      questions,
    },
  };
}

async function startServer() {
  await store.connect();
  console.log(`Connected to ${store.modeLabel}`);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  // Auth routes
  app.get('/api/auth/me', async (req, res) => {
    const user = await getRequestUser(req);
    if (!user) {
      res.json({ user: null });
      return;
    }
    res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/auth/register', async (req, res) => {
    const { name, email, password, role } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (typeof email !== 'string' || !email.includes('@') || email.trim().length < 5) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    const cleanRole: UserRole = role === 'teacher' ? 'teacher' : 'student';
    if (await store.findUserByEmail(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const user = await store.createUser({
      name,
      email,
      password,
      role: cleanRole,
    });
    const token = signToken(user.id);
    setSessionCookie(req, res, token);
    res.status(201).json({ user: sanitizeUser(user), token });
  });

  app.post('/api/auth/login', async (req, res) => {
    const { email, password, demoRole } = req.body ?? {};

    let user: StoredUser | undefined;
    if (demoRole === 'teacher') {
      user = await store.findUserByEmail('elena.rostova@quizcraft.edu');
    } else if (demoRole === 'student') {
      user = await store.findUserByEmail('maya.lin@quizcraft.edu');
    } else {
      if (typeof email !== 'string' || typeof password !== 'string') {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }
      const candidate = await store.findUserByEmail(email);
      if (!candidate || !verifyPassword(password, candidate.passwordHash, candidate.passwordSalt)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      user = candidate;
    }

    if (!user) {
      res.status(404).json({ error: 'Demo account unavailable.' });
      return;
    }

    const token = signToken(user.id);
    setSessionCookie(req, res, token);
    res.json({ user: sanitizeUser(user), token });
  });

  app.post('/api/auth/logout', (req, res) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    if (isHttps) {
      res.setHeader(
        'Set-Cookie',
        `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
      );
    } else {
      res.clearCookie(SESSION_COOKIE, { path: '/' });
    }
    res.json({ ok: true });
  });

  // Require auth middleware for app functionality
  async function requireAuth(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) {
    const user = await getRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    (req as express.Request & { authUser: StoredUser }).authUser = user;
    next();
  }

  // User count & directory routes
  app.get('/api/users/count', requireAuth, async (_req, res) => {
    const counts = await store.getUserCounts();
    res.json(counts);
  });

  app.get('/api/users', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: StoredUser }).authUser;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: 'Only teachers can view the user directory.' });
      return;
    }
    const users = await store.getUsers();
    const sanitized = users.map(sanitizeUser);
    res.json({ count: sanitized.length, users: sanitized });
  });

  // Update signed-in user profile (name, email, optional password)
  async function handleUpdateProfile(req: express.Request, res: express.Response) {
    const user = (req as express.Request & { authUser: StoredUser }).authUser;
    const { name, email, currentPassword, newPassword } = req.body ?? {};

    if (name !== undefined && (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80)) {
      res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
      return;
    }
    if (
      email !== undefined &&
      (typeof email !== 'string' || !email.includes('@') || email.trim().length < 5 || email.trim().length > 120)
    ) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const nextName = typeof name === 'string' ? name.trim() : user.name;
    const nextEmail = typeof email === 'string' ? email.trim().toLowerCase() : user.email;

    if (nextEmail !== user.email) {
      const existing = await store.findUserByEmail(nextEmail);
      if (existing && existing.id !== user.id) {
        res.status(409).json({ error: 'Another account already uses this email address.' });
        return;
      }
    }

    let passwordUpdate: { passwordHash: string; passwordSalt: string } | undefined;
    if (typeof newPassword === 'string' && newPassword.length > 0) {
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters.' });
        return;
      }
      if (
        typeof currentPassword !== 'string' ||
        !verifyPassword(currentPassword, user.passwordHash, user.passwordSalt)
      ) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
      const { hash, salt } = hashPassword(newPassword);
      passwordUpdate = { passwordHash: hash, passwordSalt: salt };
    }

    const updated = await store.updateUserProfile(user.id, {
      name: nextName,
      email: nextEmail,
      ...(passwordUpdate ?? {}),
    });

    if (!updated) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    res.json({ user: sanitizeUser(updated) });
  }

  app.put('/api/auth/profile', requireAuth, handleUpdateProfile);
  app.patch('/api/auth/profile', requireAuth, handleUpdateProfile);

  // Delete signed-in user account and clear session
  async function handleDeleteAccount(req: express.Request, res: express.Response) {
    const user = (req as express.Request & { authUser: StoredUser }).authUser;
    const deleted = await store.deleteUserAccount(user.id);
    if (!deleted) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    if (isHttps) {
      res.setHeader(
        'Set-Cookie',
        `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
      );
    } else {
      res.clearCookie(SESSION_COOKIE, { path: '/' });
    }
    res.json({ ok: true });
  }

  app.delete('/api/auth/profile', requireAuth, handleDeleteAccount);
  app.delete('/api/auth/account', requireAuth, handleDeleteAccount);

  // Quiz list
  app.get('/api/quizzes', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: StoredUser }).authUser;
    const subjectFilter = typeof req.query.subject === 'string' ? req.query.subject : 'All';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const mineOnly = req.query.mine === 'true';

    const [allAttempts, allQuizzes] = await Promise.all([
      store.getAttempts(),
      store.getQuizzes(),
    ]);
    const visible = allQuizzes
      .filter((q) => q.published || q.authorId === user.id)
      .filter((q) => (!mineOnly ? true : q.authorId === user.id))
      .filter((q) => (subjectFilter === 'All' ? true : q.subject === subjectFilter))
      .filter((q) => {
        if (!search) return true;
        return (
          q.title.toLowerCase().includes(search) ||
          q.description.toLowerCase().includes(search) ||
          q.authorName.toLowerCase().includes(search) ||
          q.subject.toLowerCase().includes(search)
        );
      })
      .map((q) => toQuizSummary(q, allAttempts));

    res.json({ quizzes: visible });
  });

  // Quiz detail
  app.get('/api/quizzes/:id', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: StoredUser }).authUser;
    const quiz = await store.findQuizById(String(req.params.id));
    if (!quiz) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    if (!quiz.published && quiz.authorId !== user.id) {
      res.status(403).json({ error: 'This draft quiz is only accessible by its creator.' });
      return;
    }

    const canEdit = quiz.authorId === user.id;
    const includeAnswers = req.query.mode === 'edit' && canEdit;
    const summary = toQuizSummary(quiz, await store.getAttempts());

    const detail: QuizDetail = {
      ...summary,
      canEdit,
      questions: quiz.questions.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        options: q.options,
        points: q.points,
        explanation: includeAnswers ? q.explanation : '',
        ...(includeAnswers ? { correctIndex: q.correctIndex } : {}),
      })),
    };

    res.json({ quiz: detail });
  });

  // Create quiz
  app.post('/api/quizzes', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: StoredUser }).authUser;
    const parsed = validateQuizPayload(req.body);
    if (parsed.error || !parsed.data) {
      res.status(400).json({ error: parsed.error ?? 'Invalid quiz payload.' });
      return;
    }

    const now = new Date().toISOString();
    const quiz: StoredQuiz = {
      id: `quiz_${crypto.randomUUID().slice(0, 8)}`,
      title: parsed.data.title,
      description: parsed.data.description,
      subject: parsed.data.subject,
      authorId: user.id,
      authorName: user.name,
      authorRole: user.role,
      timeLimitMinutes: parsed.data.timeLimitMinutes,
      published: parsed.data.published,
      createdAt: now,
      updatedAt: now,
      questions: parsed.data.questions.map((q, idx) => ({
        id: q.id || `q_${crypto.randomUUID().slice(0, 6)}_${idx + 1}`,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        points: q.points,
        explanation: q.explanation,
      })),
    };

    await store.createQuiz(quiz);
    res.status(201).json({ quiz: toQuizSummary(quiz, await store.getAttempts()) });
  });

  // Scan uploaded study module or quiz document and generate multiple-choice questions
  app.post('/api/quizzes/generate-from-file', requireAuth, async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error:
          'GEMINI_API_KEY is not configured in Settings > Secrets. Please add it to enable document scanning.',
      });
      return;
    }

    const { fileName, mimeType, base64Data, requestedCount, preferredSubject } =
      req.body ?? {};

    if (typeof fileName !== 'string' || typeof base64Data !== 'string' || !base64Data) {
      res.status(400).json({ error: 'Please upload a valid document file.' });
      return;
    }

    const lowerName = fileName.toLowerCase();
    const safeMime = typeof mimeType === 'string' ? mimeType.toLowerCase() : '';
    const buffer = Buffer.from(base64Data, 'base64');

    if (buffer.length > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'File exceeds the 10 MB upload limit.' });
      return;
    }

    const questionTarget =
      typeof requestedCount === 'number' && Number.isFinite(requestedCount)
        ? Math.max(3, Math.min(20, Math.round(requestedCount)))
        : null;

    const subjectHint =
      typeof preferredSubject === 'string' &&
      VALID_SUBJECTS.includes(preferredSubject as QuizSubject)
        ? preferredSubject
        : null;

    const countInstruction = questionTarget
      ? `Produce exactly ${questionTarget} multiple-choice questions.`
      : 'If the document already contains quiz questions, extract all clear questions (up to 15). If it is a study module or notes, generate 5 to 10 high-quality multiple-choice questions.';

    const promptText = `You are an expert curriculum designer and assessment extractor.
Analyze the uploaded file ("${fileName}").
1. Determine whether the document is an existing quiz/test ("existing_quiz"), a study module/lecture notes ("study_module"), or a mix of both ("mixed_document").
2. ${countInstruction}
3. If the document already contains questions:
   - Extract those exact questions faithfully.
   - If options are provided, keep them and identify the 0-based correctIndex accurately.
   - If the document only lists open-ended questions or answer keys without distractors, write 4 plausible, unambiguous multiple-choice options including the true answer.
4. If the document is a study module, lecture slide deck, or chapter:
   - Ground every question strictly in facts, concepts, and terminology present in the uploaded material.
   - Provide 4 plausible options per question with exactly 1 unambiguously correct answer.
5. For every question, include a concise 1-sentence explanation referencing the material and assign 20 points.
6. Choose the closest matching subject strictly from: ${VALID_SUBJECTS.join(', ')}.${
      subjectHint ? ` Prefer "${subjectHint}" if appropriate.` : ''
    }`;

    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    try {
      const isDocx =
        lowerName.endsWith('.docx') ||
        safeMime ===
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      const isPdf = lowerName.endsWith('.pdf') || safeMime === 'application/pdf';
      const isImage =
        safeMime.startsWith('image/') ||
        lowerName.endsWith('.png') ||
        lowerName.endsWith('.jpg') ||
        lowerName.endsWith('.jpeg') ||
        lowerName.endsWith('.webp');
      const isText =
        safeMime.startsWith('text/') ||
        safeMime === 'application/json' ||
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.md') ||
        lowerName.endsWith('.csv') ||
        lowerName.endsWith('.json');

      if (isDocx) {
        const extracted = await mammoth.extractRawText({ buffer });
        const textContent = extracted.value.trim();
        if (!textContent) {
          res.status(400).json({
            error: 'Could not extract readable text from this Word (.docx) document.',
          });
          return;
        }
        parts.push({
          text: `${promptText}\n\n--- DOCUMENT CONTENT (${fileName}) ---\n${textContent.slice(0, 60000)}`,
        });
      } else if (isText) {
        const textContent = buffer.toString('utf-8').trim();
        if (!textContent) {
          res.status(400).json({ error: 'The uploaded text file is empty.' });
          return;
        }
        parts.push({
          text: `${promptText}\n\n--- DOCUMENT CONTENT (${fileName}) ---\n${textContent.slice(0, 60000)}`,
        });
      } else if (isPdf) {
        parts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: base64Data,
          },
        });
        parts.push({ text: promptText });
      } else if (isImage) {
        const resolvedImageMime =
          safeMime.startsWith('image/')
            ? safeMime
            : lowerName.endsWith('.png')
              ? 'image/png'
              : lowerName.endsWith('.webp')
                ? 'image/webp'
                : 'image/jpeg';
        parts.push({
          inlineData: {
            mimeType: resolvedImageMime,
            data: base64Data,
          },
        });
        parts.push({ text: promptText });
      } else {
        res.status(400).json({
          error:
            'Unsupported file format. Please upload a PDF, Word (.docx), Text (.txt, .md, .csv), or image (.png, .jpg) file.',
        });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const baseConfig = {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            subject: {
              type: Type.STRING,
              enum: VALID_SUBJECTS,
            },
            detectedSourceType: {
              type: Type.STRING,
              enum: ['existing_quiz', 'study_module', 'mixed_document'],
            },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  prompt: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  points: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ['prompt', 'options', 'correctIndex', 'points', 'explanation'],
              },
            },
          },
          required: [
            'title',
            'description',
            'subject',
            'detectedSourceType',
            'questions',
          ],
        },
      };

      const candidateAttempts: Array<{
        model: string;
        thinkingLevel: ThinkingLevel;
      }> = [
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
      ];

      let response;
      let lastError: unknown = null;
      for (let idx = 0; idx < candidateAttempts.length; idx += 1) {
        const candidate = candidateAttempts[idx];
        try {
          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(
              () =>
                reject(
                  new Error(
                    'Upstream model request timed out due to temporary high demand. Please try again.'
                  )
                ),
              15000
            )
          );
          response = await Promise.race([
            ai.models.generateContent({
              model: candidate.model,
              contents: { parts },
              config: {
                ...baseConfig,
                thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
              },
            }),
            timeoutPromise,
          ]);
          lastError = null;
          break;
        } catch (apiErr) {
          lastError = apiErr;
          const msg = apiErr instanceof Error ? apiErr.message : String(apiErr);
          const isTransient =
            msg.includes('503') ||
            msg.includes('UNAVAILABLE') ||
            msg.includes('429') ||
            msg.includes('RESOURCE_EXHAUSTED') ||
            msg.includes('timed out') ||
            msg.includes('NOT_FOUND') ||
            msg.includes('404');
          if (!isTransient || idx === candidateAttempts.length - 1) {
            throw apiErr;
          }
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
      }
      if (!response && lastError) {
        throw lastError;
      }

      const rawText = (response?.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'The document scanner returned an empty response. Please try again.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Partial<GeneratedQuizDraft>;
      const validQuestions = (parsed.questions ?? [])
        .map((q) => {
          const cleanOptions = Array.isArray(q.options)
            ? q.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 6)
            : [];
          if (!q.prompt || cleanOptions.length < 2) return null;
          const idx =
            typeof q.correctIndex === 'number' &&
            q.correctIndex >= 0 &&
            q.correctIndex < cleanOptions.length
              ? q.correctIndex
              : 0;
          return {
            prompt: String(q.prompt).trim(),
            options: cleanOptions,
            correctIndex: idx,
            points:
              typeof q.points === 'number' && q.points >= 5 && q.points <= 100
                ? Math.round(q.points / 5) * 5
                : 20,
            explanation: String(q.explanation ?? '').trim(),
          };
        })
        .filter((q): q is NonNullable<typeof q> => q !== null);

      if (validQuestions.length === 0) {
        res.status(422).json({
          error:
            'Could not extract or generate multiple-choice questions from this file. Try uploading a clearer study module or quiz document.',
        });
        return;
      }

      const resolvedSubject = VALID_SUBJECTS.includes(parsed.subject as QuizSubject)
        ? (parsed.subject as QuizSubject)
        : (subjectHint as QuizSubject) ?? 'Information Technology';

      const draft: GeneratedQuizDraft = {
        title: String(parsed.title || fileName.replace(/\.[^.]+$/, '')).trim(),
        description: String(
          parsed.description || `Generated from uploaded file ${fileName}.`
        ).trim(),
        subject: resolvedSubject,
        detectedSourceType:
          parsed.detectedSourceType === 'existing_quiz' ||
          parsed.detectedSourceType === 'mixed_document'
            ? parsed.detectedSourceType
            : 'study_module',
        questions: validQuestions,
      };

      res.json({ draft });
    } catch (err) {
      console.error('Document scan error:', err);
      const rawMessage =
        err instanceof Error ? err.message : 'Failed to scan uploaded document.';
      let friendlyMessage = rawMessage;
      try {
        const parsedErr = JSON.parse(rawMessage) as {
          error?: { code?: number; message?: string };
        };
        if (parsedErr?.error?.message) {
          friendlyMessage = parsedErr.error.message;
        }
      } catch {
        // Not JSON; keep rawMessage
      }
      res.status(500).json({ error: friendlyMessage });
    }
  });

  // Update quiz
  app.put('/api/quizzes/:id', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: StoredUser }).authUser;
    const existing = await store.findQuizById(String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    if (existing.authorId !== user.id) {
      res.status(403).json({ error: 'Only the quiz creator can edit this quiz.' });
      return;
    }

    const parsed = validateQuizPayload(req.body);
    if (parsed.error || !parsed.data) {
      res.status(400).json({ error: parsed.error ?? 'Invalid quiz payload.' });
      return;
    }

    const updated: StoredQuiz = {
      ...existing,
      title: parsed.data.title,
      description: parsed.data.description,
      subject: parsed.data.subject,
      timeLimitMinutes: parsed.data.timeLimitMinutes,
      published: parsed.data.published,
      updatedAt: new Date().toISOString(),
      questions: parsed.data.questions.map((q, idx) => ({
        id: q.id || `q_${crypto.randomUUID().slice(0, 6)}_${idx + 1}`,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        points: q.points,
        explanation: q.explanation,
      })),
    };

    await store.updateQuiz(updated);
    res.json({ quiz: toQuizSummary(updated, await store.getAttempts()) });
  });

  // Delete quiz
  app.delete('/api/quizzes/:id', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: StoredUser }).authUser;
    const existing = await store.findQuizById(String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    if (existing.authorId !== user.id) {
      res.status(403).json({ error: 'Only the quiz creator can delete this quiz.' });
      return;
    }
    await store.deleteQuiz(existing.id);
    res.json({ ok: true });
  });

  // Submit quiz attempt for automatic server-side scoring
  app.post('/api/quizzes/:id/submit', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: StoredUser }).authUser;
    const quiz = await store.findQuizById(String(req.params.id));
    if (!quiz) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    if (!quiz.published && quiz.authorId !== user.id) {
      res.status(403).json({ error: 'This quiz is not published yet.' });
      return;
    }

    const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    const answers: (number | null)[] = quiz.questions.map((_, idx) => {
      const val = rawAnswers[idx];
      return typeof val === 'number' && Number.isInteger(val) ? val : null;
    });
    const timeTakenSeconds =
      typeof req.body?.timeTakenSeconds === 'number' &&
      Number.isFinite(req.body.timeTakenSeconds)
        ? Math.max(1, Math.min(7200, Math.round(req.body.timeTakenSeconds)))
        : 60;

    const evaluated = scoreQuizAnswers(quiz, answers);
    const attempt: QuizAttempt = {
      id: `att_${crypto.randomUUID().slice(0, 8)}`,
      quizId: quiz.id,
      quizTitle: quiz.title,
      subject: quiz.subject,
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      score: evaluated.score,
      maxScore: evaluated.maxScore,
      percentage: evaluated.percentage,
      correctCount: evaluated.correctCount,
      totalQuestions: quiz.questions.length,
      timeTakenSeconds,
      completedAt: new Date().toISOString(),
      answers,
      results: evaluated.results,
    };

    await store.addAttempt(attempt);

    const quizLeaderboard = await buildQuizLeaderboard(quiz.id, 'all');
    const rankIndex = quizLeaderboard.findIndex((entry) => entry.userId === user.id);

    res.status(201).json({
      attempt,
      quizRank: rankIndex !== -1 ? rankIndex + 1 : null,
      totalEntries: quizLeaderboard.length,
    });
  });

  // Get attempt review
  app.get('/api/attempts/:id', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: StoredUser }).authUser;
    const attempt = await store.findAttemptById(String(req.params.id));
    if (!attempt) {
      res.status(404).json({ error: 'Attempt not found.' });
      return;
    }
    const quiz = await store.findQuizById(attempt.quizId);
    const isAuthor = quiz?.authorId === user.id;
    if (attempt.userId !== user.id && user.role !== 'teacher' && !isAuthor) {
      res.status(403).json({ error: 'You do not have access to this attempt.' });
      return;
    }
    res.json({ attempt });
  });

  // Leaderboard endpoint
  app.get('/api/leaderboard', requireAuth, async (req, res) => {
    const quizId = typeof req.query.quizId === 'string' ? req.query.quizId : 'all';
    const roleFilter = typeof req.query.role === 'string' ? req.query.role : 'all';

    const [entries, allQuizzes] = await Promise.all([
      quizId === 'all'
        ? buildGlobalLeaderboard(roleFilter)
        : buildQuizLeaderboard(quizId, roleFilter),
      store.getQuizzes(),
    ]);

    const quizzes = allQuizzes
      .filter((q) => q.published)
      .map((q) => ({ id: q.id, title: q.title, subject: q.subject }));

    res.json({ entries, quizzes });
  });

  // Performance Analytics endpoint
  app.get('/api/analytics', requireAuth, async (req, res) => {
    const user = (req as express.Request & { authUser: StoredUser }).authUser;
    const requestedScope = req.query.scope === 'class' ? 'class' : 'personal';
    const selectedQuizId =
      typeof req.query.quizId === 'string' ? req.query.quizId : '';

    const [allAttempts, allQuizzes] = await Promise.all([
      store.getAttempts(),
      store.getQuizzes(),
    ]);

    const scopedAttempts =
      requestedScope === 'class'
        ? allAttempts
        : allAttempts.filter((a) => a.userId === user.id);

    const totalAttempts = scopedAttempts.length;
    const averagePercentage =
      totalAttempts > 0
        ? Math.round(
            scopedAttempts.reduce((acc, a) => acc + a.percentage, 0) / totalAttempts
          )
        : 0;
    const bestPercentage =
      totalAttempts > 0
        ? Math.max(...scopedAttempts.map((a) => a.percentage))
        : 0;
    const totalPointsEarned = scopedAttempts.reduce((acc, a) => acc + a.score, 0);
    const quizzesCreated = allQuizzes.filter((q) => q.authorId === user.id).length;
    const uniqueQuizzesTaken = new Set(scopedAttempts.map((a) => a.quizId)).size;

    const subjectMap = new Map<
      QuizSubject,
      { attempts: number; sumPercentage: number; totalPoints: number }
    >();
    for (const attempt of scopedAttempts) {
      const current = subjectMap.get(attempt.subject) ?? {
        attempts: 0,
        sumPercentage: 0,
        totalPoints: 0,
      };
      current.attempts += 1;
      current.sumPercentage += attempt.percentage;
      current.totalPoints += attempt.score;
      subjectMap.set(attempt.subject, current);
    }

    const subjectBreakdown = Array.from(subjectMap.entries()).map(([subject, val]) => ({
      subject,
      attempts: val.attempts,
      averagePercentage: Math.round(val.sumPercentage / val.attempts),
      totalPoints: val.totalPoints,
    }));

    const scoreTrend = [...scopedAttempts]
      .sort((a, b) => a.completedAt.localeCompare(b.completedAt))
      .slice(-12)
      .map((a) => ({
        attemptId: a.id,
        quizTitle: a.quizTitle,
        percentage: a.percentage,
        completedAt: a.completedAt,
        userName: a.userName,
      }));

    // Quiz item analysis (for selected quiz, or first quiz with attempts)
    const quizzesWithCounts = allQuizzes
      .filter((q) => q.published || q.authorId === user.id)
      .map((q) => ({
        id: q.id,
        title: q.title,
        attemptCount: allAttempts.filter((a) => a.quizId === q.id).length,
      }));

    const targetQuiz =
      allQuizzes.find((q) => q.id === selectedQuizId) ??
      allQuizzes.find((q) => allAttempts.some((a) => a.quizId === q.id)) ??
      allQuizzes[0];

    let quizItemAnalysis: QuizItemAnalysis | null = null;
    if (targetQuiz) {
      const targetAttempts = allAttempts.filter((a) => a.quizId === targetQuiz.id);
      const quizAvg =
        targetAttempts.length > 0
          ? Math.round(
              targetAttempts.reduce((acc, a) => acc + a.percentage, 0) /
                targetAttempts.length
            )
          : 0;

      quizItemAnalysis = {
        quizId: targetQuiz.id,
        quizTitle: targetQuiz.title,
        attemptCount: targetAttempts.length,
        averagePercentage: quizAvg,
        questions: targetQuiz.questions.map((question, qIdx) => {
          const optionCounts = question.options.map(() => 0);
          let correctResponses = 0;
          let totalResponses = 0;

          for (const attempt of targetAttempts) {
            const chosen = attempt.answers[qIdx];
            if (typeof chosen === 'number' && chosen >= 0 && chosen < question.options.length) {
              optionCounts[chosen] += 1;
              totalResponses += 1;
              if (chosen === question.correctIndex) {
                correctResponses += 1;
              }
            }
          }

          return {
            questionId: question.id,
            index: qIdx + 1,
            prompt: question.prompt,
            options: question.options,
            correctIndex: question.correctIndex,
            correctRate:
              totalResponses > 0
                ? Math.round((correctResponses / totalResponses) * 100)
                : 0,
            totalResponses,
            optionCounts,
          };
        }),
      };
    }

    const overview: AnalyticsOverview = {
      totalAttempts,
      averagePercentage,
      bestPercentage,
      totalPointsEarned,
      quizzesCreated,
      quizzesTaken: uniqueQuizzesTaken,
      subjectBreakdown,
      scoreTrend,
      recentAttempts: scopedAttempts.slice(0, 12).map((a) => ({
        ...a,
        results: undefined,
      })),
      quizItemAnalysis,
      availableQuizzes: quizzesWithCounts,
    };

    res.json({ analytics: overview });
  });

  // Dev / Production serving
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (isProd && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`QuizCraft server listening on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close();
    await store.close();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

startServer().catch(async (err) => {
  console.error('Failed to start QuizCraft server:', err);
  await store.close().catch(() => {});
  process.exit(1);
});
