import { supabase } from "@/lib/supabase";
import { LiveQuizEvent, LiveQuizAnswer, LiveQuizScore } from "@/types/quiz";

// ms of remaining time -> points. Also used by UI to display max points/question.
export const MS_PER_POINT = 100;

// ── Events ────────────────────────────────────────────────────────────────────

export const createLiveEvent = async (
  quizId: string,
  quizTitle: string,
  scheduledAt: Date,
  questionDurationMs: number,
  createdBy: string
): Promise<LiveQuizEvent> => {
  const { data, error } = await supabase
    .from("live_quiz_events")
    .insert({
      quiz_id: quizId,
      quiz_title: quizTitle,
      scheduled_at: scheduledAt.toISOString(),
      question_duration_ms: questionDurationMs,
      status: "scheduled",
      current_question_index: -1,
      question_started_at: null,
      created_by: createdBy,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const fetchLiveEvents = async (): Promise<LiveQuizEvent[]> => {
  const { data, error } = await supabase
    .from("live_quiz_events")
    .select("*")
    .order("scheduled_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
};

export const fetchLiveEvent = async (eventId: string): Promise<LiveQuizEvent> => {
  const { data, error } = await supabase
    .from("live_quiz_events")
    .select("*")
    .eq("id", eventId)
    .single();
  if (error) throw error;
  return data;
};

export const deleteLiveEvent = async (eventId: string): Promise<void> => {
  const { error } = await supabase
    .from("live_quiz_events")
    .delete()
    .eq("id", eventId);
  if (error) throw error;
};

// ── Admin Controls ─────────────────────────────────────────────────────────────

export const startLiveEvent = async (eventId: string): Promise<void> => {
  const { error } = await supabase
    .from("live_quiz_events")
    .update({
      status: "active",
      current_question_index: 0,
      question_started_at: new Date().toISOString(),
    })
    .eq("id", eventId);
  if (error) throw error;
};

export const advanceQuestion = async (
  eventId: string,
  nextIndex: number,
  totalQuestions: number
): Promise<void> => {
  if (nextIndex >= totalQuestions) {
    // All questions done — complete the event and finalize scores
    const { error } = await supabase
      .from("live_quiz_events")
      .update({ status: "completed", current_question_index: nextIndex })
      .eq("id", eventId);
    if (error) throw error;
    await finalizeLiveScores(eventId);
    return;
  }

  const { error } = await supabase
    .from("live_quiz_events")
    .update({
      current_question_index: nextIndex,
      question_started_at: new Date().toISOString(),
    })
    .eq("id", eventId);
  if (error) throw error;
};

// ── Answers ───────────────────────────────────────────────────────────────────

export const submitLiveAnswer = async (
  eventId: string,
  userId: string,
  userName: string,
  questionId: string,
  questionIndex: number,
  selectedOption: string,
  correctAnswer: string,
  questionStartedAt: string,
  questionDurationMs: number
): Promise<number> => {
  const now = Date.now();
  const startedAt = new Date(questionStartedAt).getTime();
  const responseMs = Math.max(0, Math.min(now - startedAt, questionDurationMs));
  const isCorrect = selectedOption === correctAnswer;
  const pointsEarned = isCorrect ? (questionDurationMs - responseMs) / MS_PER_POINT : 0;

  const { error } = await supabase.from("live_quiz_answers").insert({
    event_id: eventId,
    user_id: userId,
    user_name: userName,
    question_id: questionId,
    question_index: questionIndex,
    selected_option: selectedOption,
    answer_locked_at: new Date(now).toISOString(),
    response_ms: responseMs,
    points_earned: Number(pointsEarned.toFixed(2)),
    is_correct: isCorrect,
  });

  if (error && error.code !== "23505") throw error; // ignore duplicate (already answered)
  return pointsEarned;
};

export const getUserAnswersForEvent = async (
  eventId: string,
  userId: string
): Promise<LiveQuizAnswer[]> => {
  const { data, error } = await supabase
    .from("live_quiz_answers")
    .select("*")
    .eq("event_id", eventId)
    .eq("user_id", userId);
  if (error) throw error;
  return data ?? [];
};

// ── Scores ────────────────────────────────────────────────────────────────────

const finalizeLiveScores = async (eventId: string): Promise<void> => {
  // Aggregate from live_quiz_answers grouped by user
  const { data: answers, error: aErr } = await supabase
    .from("live_quiz_answers")
    .select("user_id, user_name, points_earned, is_correct")
    .eq("event_id", eventId);
  if (aErr) throw aErr;

  const { data: event, error: eErr } = await supabase
    .from("live_quiz_events")
    .select("quiz_id, quiz_title, current_question_index")
    .eq("id", eventId)
    .single();
  if (eErr) throw eErr;

  const totals: Record<string, { user_name: string; points: number; correct: number }> = {};
  for (const a of answers ?? []) {
    if (!totals[a.user_id]) totals[a.user_id] = { user_name: a.user_name, points: 0, correct: 0 };
    totals[a.user_id].points += Number(a.points_earned);
    if (a.is_correct) totals[a.user_id].correct += 1;
  }

  const totalQuestions = event.current_question_index; // index after last question = count

  const rows = Object.entries(totals).map(([userId, t]) => ({
    event_id: eventId,
    quiz_id: event.quiz_id,
    quiz_title: event.quiz_title,
    user_id: userId,
    user_name: t.user_name,
    total_points: Number(t.points.toFixed(2)),
    correct_answers: t.correct,
    total_questions: totalQuestions,
    finished_at: new Date().toISOString(),
  }));

  if (rows.length === 0) return;

  const { error } = await supabase
    .from("live_quiz_scores")
    .upsert(rows, { onConflict: "event_id,user_id" });
  if (error) throw error;
};

export const getLiveEventLeaderboard = async (eventId: string): Promise<LiveQuizScore[]> => {
  const { data, error } = await supabase
    .from("live_quiz_scores")
    .select("*")
    .eq("event_id", eventId)
    .order("total_points", { ascending: false });
  if (error) throw error;
  return data ?? [];
};

// Events that have finalized scores — used to populate the Arena leaderboard picker
export const fetchCompletedLiveEvents = async (): Promise<LiveQuizEvent[]> => {
  const { data, error } = await supabase
    .from("live_quiz_events")
    .select("*")
    .eq("status", "completed")
    .order("scheduled_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
};

export const getUserLiveScores = async (userId: string): Promise<LiveQuizScore[]> => {
  const { data, error } = await supabase
    .from("live_quiz_scores")
    .select("*")
    .eq("user_id", userId)
    .order("finished_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
};

// ── Realtime ──────────────────────────────────────────────────────────────────

export const subscribeToLiveEvent = (
  eventId: string,
  onUpdate: (event: LiveQuizEvent) => void
) => {
  const channel = supabase
    .channel(`live_event_${eventId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "live_quiz_events",
        filter: `id=eq.${eventId}`,
      },
      (payload) => onUpdate(payload.new as LiveQuizEvent)
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
};

export const subscribeToEventAnswers = (
  eventId: string,
  onInsert: (answer: LiveQuizAnswer) => void
) => {
  const channel = supabase
    .channel(`live_answers_${eventId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "live_quiz_answers",
        filter: `event_id=eq.${eventId}`,
      },
      (payload) => onInsert(payload.new as LiveQuizAnswer)
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
};
