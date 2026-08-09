import { supabase } from "@/lib/supabase";
import { QuizResult } from "@/types/quiz";

export interface LeaderboardEntry {
  user_id: string;
  user_name: string;
  quiz_id: string;
  quiz_title: string;
  score: number;
  total_questions: number;
  percentage: number;
  created_at: string;
}

const ADMIN_LS_KEY = "cricmawa_admin_scores";

export const saveAdminScoreLocally = (userId: string, result: QuizResult): void => {
  const raw = localStorage.getItem(ADMIN_LS_KEY);
  const all: Record<string, QuizResult[]> = raw ? JSON.parse(raw) : {};
  if (!all[userId]) all[userId] = [];
  all[userId].unshift(result);
  localStorage.setItem(ADMIN_LS_KEY, JSON.stringify(all));
};

export const getAdminScoresLocally = (userId: string): QuizResult[] => {
  const raw = localStorage.getItem(ADMIN_LS_KEY);
  if (!raw) return [];
  const all: Record<string, QuizResult[]> = JSON.parse(raw);
  return all[userId] ?? [];
};

export const clearAdminScoresLocally = (userId: string): void => {
  const raw = localStorage.getItem(ADMIN_LS_KEY);
  if (!raw) return;
  const all: Record<string, QuizResult[]> = JSON.parse(raw);
  delete all[userId];
  localStorage.setItem(ADMIN_LS_KEY, JSON.stringify(all));
};

export const saveQuizResult = async (
  userId: string,
  userName: string,
  result: QuizResult,
  isAdmin = false
): Promise<void> => {
  if (isAdmin) saveAdminScoreLocally(userId, result);

  const { error } = await supabase.from("quiz_scores").insert({
    user_id: userId,
    user_name: userName,
    quiz_id: result.quizId,
    quiz_title: result.quizTitle,
    score: result.score,
    total_questions: result.totalQuestions,
    percentage: Math.round((result.score / result.totalQuestions) * 100),
    time_taken: result.timeTaken ?? null,
    is_admin: isAdmin,
    created_at: result.date,
  });
  if (error) throw error;
};

export const getUserScores = async (userId: string): Promise<QuizResult[]> => {
  const { data, error } = await supabase
    .from("quiz_scores")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    quizId: row.quiz_id,
    quizTitle: row.quiz_title,
    score: row.score,
    totalQuestions: row.total_questions,
    date: row.created_at,
  }));
};

// admins bypass the one-time check — pass isAdmin=true to skip
export const hasUserPlayedQuiz = async (
  userId: string,
  quizId: string,
  isAdmin = false
): Promise<boolean> => {
  if (isAdmin) return false;
  const { data, error } = await supabase
    .from("quiz_scores")
    .select("id")
    .eq("user_id", userId)
    .eq("quiz_id", quizId)
    .limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
};

export const clearUserScores = async (userId: string): Promise<void> => {
  const { error } = await supabase
    .from("quiz_scores")
    .delete()
    .eq("user_id", userId);
  if (error) throw error;
};

export const getAllTimeLeaderboard = async (): Promise<LeaderboardEntry[]> => {
  const { data, error } = await supabase
    .from("quiz_scores")
    .select("user_id, user_name, quiz_id, quiz_title, score, total_questions, percentage, created_at")
    .eq("is_admin", false)
    .order("percentage", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(50);

  if (error) throw error;
  return data ?? [];
};

export const getWeeklyLeaderboard = async (): Promise<LeaderboardEntry[]> => {
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);

  const { data, error } = await supabase
    .from("quiz_scores")
    .select("user_id, user_name, quiz_id, quiz_title, score, total_questions, percentage, created_at")
    .eq("is_admin", false)
    .gte("created_at", weekAgo.toISOString())
    .order("percentage", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(50);

  if (error) throw error;
  return data ?? [];
};

export const getQuizLeaderboard = async (quizId: string): Promise<LeaderboardEntry[]> => {
  const { data, error } = await supabase
    .from("quiz_scores")
    .select("user_id, user_name, quiz_id, quiz_title, score, total_questions, percentage, created_at")
    .eq("quiz_id", quizId)
    .eq("is_admin", false)
    .order("percentage", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(50);

  if (error) throw error;
  return data ?? [];
};
