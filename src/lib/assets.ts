import type { QuizSubject } from '../types.ts';

export const HERO_VECTOR_PATH = '/src/assets/images/quizcraft_hero_vector_1794650763739.jpg';

export const SUBJECT_BANNERS: Record<QuizSubject, string> = {
  'Information Technology': '/src/assets/images/subject_networking_vector_1795254885697.jpg',
  Networking: '/src/assets/images/subject_networking_vector_1795254885697.jpg',
  Cybersecurity: '/src/assets/images/subject_cybersecurity_vector_1795254888217.jpg',
  'Database Systems': '/src/assets/images/subject_cybersecurity_vector_1795254888217.jpg',
  'Web Development': '/src/assets/images/subject_computing_vector_1794650764916.jpg',
  'Cloud Computing': '/src/assets/images/subject_networking_vector_1795254885697.jpg',
  'Computer Science': '/src/assets/images/subject_computing_vector_1794650764916.jpg',
  Science: '/src/assets/images/subject_science_vector_1794650764410.jpg',
  Mathematics: '/src/assets/images/subject_math_vector_1794650764300.jpg',
  History: '/src/assets/images/subject_computing_vector_1794650764916.jpg',
  Literature: '/src/assets/images/subject_math_vector_1794650764300.jpg',
};

export const SUBJECT_LIST: QuizSubject[] = [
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

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
