
export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswer: string;
}

export interface Quiz {
  id: string;
  title: string;
  description: string;
  image?: string;
  category: string;
  questions: QuizQuestion[];
}

export interface QuizResult {
  quizId: string;
  quizTitle: string;
  score: number;
  totalQuestions: number;
  date: string;
  timeTaken?: number; // seconds
}

export interface UserScore {
  userId: string;
  results: QuizResult[];
}

export type LiveEventStatus = "scheduled" | "active" | "completed";

export interface LiveQuizEvent {
  id: string;
  quiz_id: string;
  quiz_title: string;
  scheduled_at: string;
  question_duration_ms: number;
  status: LiveEventStatus;
  current_question_index: number; // -1 = lobby, 0+ = question index
  question_started_at: string | null;
  created_by: string;
  created_at: string;
}

export interface LiveQuizAnswer {
  id: string;
  event_id: string;
  user_id: string;
  user_name: string;
  question_id: string;
  question_index: number;
  selected_option: string;
  answer_locked_at: string;
  response_ms: number;
  points_earned: number;
  is_correct: boolean;
}

export interface LiveQuizScore {
  id: string;
  event_id: string;
  quiz_id: string;
  quiz_title: string;
  user_id: string;
  user_name: string;
  total_points: number;
  correct_answers: number;
  total_questions: number;
  finished_at: string;
}
