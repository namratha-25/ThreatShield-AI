// Cyber Awareness Quiz: API types. The screen's own texts are under "quiz" in src/i18n.
// Questions, grades and tips come from the backend data file via /api/safety/quiz.

import type { Lang } from '../../i18n';
import type { Multi } from './scamRoom';

export type OptionId = 'A' | 'B' | 'C' | 'D';

export interface QuizQuestion {
  id: string;
  category: string;
  scenario: Multi;
  options: { id: OptionId; text: Multi }[];
}

export interface QuizStart {
  session_id: string;
  will_save: boolean;
  categories: { id: string; name: Multi }[];
  questions: QuizQuestion[];
}

export interface QuizCheck {
  question_id: string;
  answer: OptionId;
  correct: boolean;
  correct_answer: OptionId;
  explanation: Multi;
  tip: Multi;
}

export interface QuizReport {
  attempt_id: string;
  saved: boolean;
  name: string | null;
  finished_at: string;
  certificate_id: string;
  score: number;
  max_score: number;
  grade: { id: string; title: Multi; message: Multi };
  categories: { id: string; name: Multi; correct: number; total: number; score: number; max_score: number }[];
  weak_spots: { category: string; name: Multi; tips: Multi[] }[];
}

export interface QuizHistory {
  attempts: {
    attempt_id: string;
    certificate_id: string;
    finished_at: string;
    score: number;
    grade: { id: string; title: Multi };
  }[];
  total_attempts: number;
  best_score: number | null;
  improvement: number | null;
}

/** Dates are shown in Indian time, like the PDF. */
export function formatDate(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : `${lang}-IN`, {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}
