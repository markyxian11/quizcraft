export type UserRole = 'teacher' | 'student';

export type QuizSubject =
  | 'Information Technology'
  | 'Networking'
  | 'Cybersecurity'
  | 'Database Systems'
  | 'Web Development'
  | 'Cloud Computing'
  | 'Computer Science'
  | 'Science'
  | 'Mathematics'
  | 'History'
  | 'Literature';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex?: number;
  points: number;
  explanation: string;
}

export interface QuizSummary {
  id: string;
  title: string;
  description: string;
  subject: QuizSubject;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  timeLimitMinutes: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
  questionCount: number;
  totalPoints: number;
  attemptCount: number;
  averagePercentage: number;
}

export interface QuizDetail extends QuizSummary {
  questions: QuizQuestion[];
  canEdit: boolean;
}

export interface QuestionResult {
  questionId: string;
  prompt: string;
  options: string[];
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  earnedPoints: number;
  maxPoints: number;
  explanation: string;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  quizTitle: string;
  subject: QuizSubject;
  userId: string;
  userName: string;
  userRole: UserRole;
  score: number;
  maxScore: number;
  percentage: number;
  correctCount: number;
  totalQuestions: number;
  timeTakenSeconds: number;
  completedAt: string;
  answers: (number | null)[];
  results?: QuestionResult[];
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  userName: string;
  userRole: UserRole;
  totalPoints: number;
  maxPossiblePoints: number;
  averagePercentage: number;
  quizzesCompleted: number;
  fastestTimeSeconds: number;
  bestScorePercentage: number;
  lastActiveAt: string;
}

export interface SubjectMetric {
  subject: QuizSubject;
  attempts: number;
  averagePercentage: number;
  totalPoints: number;
}

export interface ScoreTrendPoint {
  attemptId: string;
  quizTitle: string;
  percentage: number;
  completedAt: string;
  userName: string;
}

export interface QuestionItemAnalysis {
  questionId: string;
  index: number;
  prompt: string;
  options: string[];
  correctIndex: number;
  correctRate: number;
  totalResponses: number;
  optionCounts: number[];
}

export interface QuizItemAnalysis {
  quizId: string;
  quizTitle: string;
  attemptCount: number;
  averagePercentage: number;
  questions: QuestionItemAnalysis[];
}

export interface AnalyticsOverview {
  totalAttempts: number;
  averagePercentage: number;
  bestPercentage: number;
  totalPointsEarned: number;
  quizzesCreated: number;
  quizzesTaken: number;
  subjectBreakdown: SubjectMetric[];
  scoreTrend: ScoreTrendPoint[];
  recentAttempts: QuizAttempt[];
  quizItemAnalysis: QuizItemAnalysis | null;
  availableQuizzes: { id: string; title: string; attemptCount: number }[];
}

export interface GeneratedQuizDraft {
  title: string;
  description: string;
  subject: QuizSubject;
  detectedSourceType: 'existing_quiz' | 'study_module' | 'mixed_document';
  questions: {
    prompt: string;
    options: string[];
    correctIndex: number;
    points: number;
    explanation: string;
  }[];
}
