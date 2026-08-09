import { useUser } from "@clerk/clerk-react";
import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, Radio, Clock, Lock, Trophy, CheckCircle, XCircle } from "lucide-react";
import {
  fetchLiveEvent,
  subscribeToLiveEvent,
  submitLiveAnswer,
  getUserAnswersForEvent,
  getLiveEventLeaderboard,
  MS_PER_POINT,
} from "@/services/liveQuizService";
import { fetchQuizById } from "@/services/quizService";
import { LiveQuizEvent, LiveQuizScore, Quiz, LiveQuizAnswer } from "@/types/quiz";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";

type Phase = "loading" | "lobby" | "question" | "waiting" | "completed";

const LiveQuiz = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const { user, isLoaded } = useUser();

  const [event, setEvent] = useState<LiveQuizEvent | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [leaderboard, setLeaderboard] = useState<LiveQuizScore[]>([]);
  const [myAnswers, setMyAnswers] = useState<LiveQuizAnswer[]>([]);

  // Per-question state
  const [selected, setSelected] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [pointsEarned, setPointsEarned] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const derivePhase = useCallback((evt: LiveQuizEvent): Phase => {
    if (evt.status === "completed") return "completed";
    if (evt.status === "scheduled" || evt.current_question_index < 0) return "lobby";
    return "question";
  }, []);

  const resetForQuestion = useCallback(() => {
    setSelected(null);
    setLocked(false);
    setPointsEarned(null);
  }, []);

  // Load initial data
  useEffect(() => {
    if (!eventId) return;
    const load = async () => {
      const evt = await fetchLiveEvent(eventId);
      setEvent(evt);
      const q = await fetchQuizById(evt.quiz_id);
      setQuiz(q ?? null);
      setPhase(derivePhase(evt));
      if (evt.status === "completed") {
        const [lb, answers] = await Promise.all([
          getLiveEventLeaderboard(eventId),
          user ? getUserAnswersForEvent(eventId, user.id) : Promise.resolve([]),
        ]);
        setLeaderboard(lb);
        setMyAnswers(answers);
      }
    };
    load();
  }, [eventId, user, derivePhase]);

  // Realtime subscription
  useEffect(() => {
    if (!eventId) return;
    const unsub = subscribeToLiveEvent(eventId, async (updated) => {
      const prev = event;
      setEvent(updated);
      const newPhase = derivePhase(updated);
      setPhase(newPhase);

      // New question arrived — reset answer state
      if (
        prev &&
        updated.status === "active" &&
        updated.current_question_index !== prev.current_question_index
      ) {
        resetForQuestion();
      }

      if (newPhase === "completed") {
        const [lb, answers] = await Promise.all([
          getLiveEventLeaderboard(eventId),
          user ? getUserAnswersForEvent(eventId, user.id) : Promise.resolve([]),
        ]);
        setLeaderboard(lb);
        setMyAnswers(answers);
      }
    });
    return () => { unsub(); };
  }, [eventId, event, user, derivePhase, resetForQuestion]);

  // Countdown timer
  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (!event || event.status !== "active" || !event.question_started_at) return;

    const tick = () => {
      const elapsed = Date.now() - new Date(event.question_started_at!).getTime();
      const left = Math.max(0, event.question_duration_ms - elapsed);
      setTimeLeft(left);
      if (left === 0 && timerRef.current) clearInterval(timerRef.current);
    };
    tick();
    timerRef.current = setInterval(tick, 100);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [event?.current_question_index, event?.question_started_at, event?.status, event?.question_duration_ms]);

  const handleLock = async () => {
    if (!selected || locked || !event || !quiz || !user || !eventId) return;
    const qIdx = event.current_question_index;
    const q = quiz.questions[qIdx];
    if (!q || !event.question_started_at) return;
    setLocked(true);
    try {
      const pts = await submitLiveAnswer(
        eventId,
        user.id,
        user.fullName ?? user.username ?? "Anonymous",
        q.id,
        qIdx,
        selected,
        q.correctAnswer,
        event.question_started_at,
        event.question_duration_ms
      );
      setPointsEarned(pts);
    } catch (e) {
      console.error(e);
      setLocked(false);
      toast({ title: "Failed to submit answer", variant: "destructive" });
    }
  };

  if (!isLoaded || phase === "loading") {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!event || !quiz) {
    return <p className="p-8 text-center text-muted-foreground">Event not found.</p>;
  }

  // ── LOBBY ──────────────────────────────────────────────────────────────────
  if (phase === "lobby") {
    return <LobbyScreen event={event} quiz={quiz} isSignedIn={!!user} />;
  }

  // ── COMPLETED ──────────────────────────────────────────────────────────────
  if (phase === "completed") {
    return (
      <CompletedScreen
        event={event}
        quiz={quiz}
        leaderboard={leaderboard}
        myAnswers={myAnswers}
        userId={user?.id}
      />
    );
  }

  // ── ACTIVE QUESTION ────────────────────────────────────────────────────────
  const qIdx = event.current_question_index;
  const currentQ = quiz.questions[qIdx];
  const totalQ = quiz.questions.length;
  const pct = (timeLeft / event.question_duration_ms) * 100;
  const isCorrect = locked && selected === currentQ.correctAnswer;

  return (
    <div className="min-h-screen bg-page flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-xl">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-green-500 animate-pulse" />
            <span className="text-sm font-medium">{event.quiz_title}</span>
          </div>
          <span className="text-sm text-muted-foreground">Q{qIdx + 1}/{totalQ}</span>
        </div>

        {/* Timer bar */}
        <div className="h-2 rounded-full bg-muted mb-6 overflow-hidden">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-100",
              pct > 50 ? "bg-green-500" : pct > 20 ? "bg-yellow-500" : "bg-red-500"
            )}
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Question */}
        <Card className="mb-4">
          <CardContent className="pt-6">
            <div className="flex items-start justify-between gap-4 mb-6">
              <p className="text-lg font-semibold leading-snug">{currentQ.question}</p>
              <div className={cn(
                "flex items-center gap-1 text-sm font-bold tabular-nums shrink-0",
                pct > 50 ? "text-green-500" : pct > 20 ? "text-yellow-500" : "text-red-500"
              )}>
                <Clock className="h-4 w-4" />
                {(timeLeft / 1000).toFixed(1)}s
              </div>
            </div>

            <div className="space-y-2">
              {currentQ.options.map((opt) => {
                let variant: string = "border-border bg-card hover:border-indigo-500/50";
                if (locked) {
                  if (opt === currentQ.correctAnswer) variant = "border-green-500 bg-green-500/10";
                  else if (opt === selected) variant = "border-red-500 bg-red-500/10";
                  else variant = "border-border bg-card opacity-50";
                } else if (opt === selected) {
                  variant = "border-indigo-500 bg-indigo-500/10";
                }
                return (
                  <button
                    key={opt}
                    disabled={locked || timeLeft === 0}
                    onClick={() => !locked && setSelected(opt)}
                    className={cn(
                      "w-full text-left px-4 py-3 rounded-lg border transition-all text-sm font-medium",
                      variant,
                      !locked && timeLeft > 0 && "cursor-pointer"
                    )}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Lock button / result */}
        {!locked ? (
          <Button
            onClick={handleLock}
            disabled={!selected || timeLeft === 0 || !user}
            className="w-full"
            size="lg"
          >
            <Lock className="h-4 w-4 mr-2" />
            {!user ? "Sign in to answer" : timeLeft === 0 ? "Time's up!" : "Lock Answer"}
          </Button>
        ) : (
          <div className={cn(
            "flex items-center justify-between px-5 py-4 rounded-xl border",
            isCorrect ? "border-green-500 bg-green-500/10" : "border-red-500 bg-red-500/10"
          )}>
            <div className="flex items-center gap-2">
              {isCorrect
                ? <CheckCircle className="h-5 w-5 text-green-500" />
                : <XCircle className="h-5 w-5 text-red-500" />}
              <span className="font-medium">{isCorrect ? "Correct!" : "Wrong"}</span>
            </div>
            {pointsEarned !== null && (
              <span className="font-bold text-lg tabular-nums">
                +{pointsEarned.toFixed(2)} pts
              </span>
            )}
          </div>
        )}

        {locked && (
          <p className="text-center text-sm text-muted-foreground mt-4 animate-pulse">
            Waiting for next question…
          </p>
        )}
      </div>
    </div>
  );
};

// ── Sub-components ──────────────────────────────────────────────────────────

const LobbyScreen = ({
  event,
  quiz,
  isSignedIn,
}: {
  event: LiveQuizEvent;
  quiz: Quiz;
  isSignedIn: boolean;
}) => {
  const [countdown, setCountdown] = useState("");

  useEffect(() => {
    const tick = () => {
      const diff = new Date(event.scheduled_at).getTime() - Date.now();
      if (diff <= 0) { setCountdown("Starting soon — waiting for admin"); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setCountdown(h > 0 ? `${h}h ${m}m ${s}s` : m > 0 ? `${m}m ${s}s` : `${s}s`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [event.scheduled_at]);

  return (
    <div className="min-h-screen bg-page flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="inline-flex items-center justify-center h-20 w-20 rounded-full bg-indigo-500/10 border border-indigo-500/20 mx-auto">
          <Radio className="h-9 w-9 text-indigo-500" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground uppercase tracking-widest mb-1">Live Quiz</p>
          <h1 className="text-3xl font-extrabold">{event.quiz_title}</h1>
        </div>
        <Card>
          <CardContent className="pt-6 space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Questions</span>
              <span className="font-medium">{quiz.questions.length}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Time per question</span>
              <span className="font-medium">{event.question_duration_ms / 1000}s</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Max points/question</span>
              <span className="font-medium">{event.question_duration_ms / MS_PER_POINT}</span>
            </div>
            <div className="border-t pt-3">
              <p className="text-xs text-muted-foreground mb-1">Starts in</p>
              <p className="text-2xl font-bold tabular-nums text-indigo-500">{countdown}</p>
            </div>
          </CardContent>
        </Card>
        {!isSignedIn && (
          <p className="text-sm text-amber-600 dark:text-amber-300">
            Sign in before the quiz starts to submit answers and appear on the leaderboard.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Stay on this page. Questions will appear automatically when the admin starts.
        </p>
      </div>
    </div>
  );
};

const CompletedScreen = ({
  event,
  quiz,
  leaderboard,
  myAnswers,
  userId,
}: {
  event: LiveQuizEvent;
  quiz: Quiz;
  leaderboard: LiveQuizScore[];
  myAnswers: LiveQuizAnswer[];
  userId?: string;
}) => {
  const myScore = leaderboard.find((r) => r.user_id === userId);
  const myRank = myScore ? leaderboard.findIndex((r) => r.user_id === userId) + 1 : null;

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <div className="text-center mb-8">
        <Trophy className="h-12 w-12 text-yellow-500 mx-auto mb-3" />
        <h1 className="text-3xl font-extrabold mb-1">{event.quiz_title}</h1>
        <p className="text-muted-foreground">Quiz completed</p>
        {myScore && myRank && (
          <div className="mt-4 inline-flex gap-6 rounded-xl border bg-card px-8 py-4">
            <div className="text-center">
              <p className="text-xs text-muted-foreground">Your Points</p>
              <p className="text-2xl font-bold tabular-nums">{myScore.total_points.toFixed(2)}</p>
            </div>
            <div className="w-px bg-border" />
            <div className="text-center">
              <p className="text-xs text-muted-foreground">Rank</p>
              <p className="text-2xl font-bold">#{myRank}</p>
            </div>
            <div className="w-px bg-border" />
            <div className="text-center">
              <p className="text-xs text-muted-foreground">Correct</p>
              <p className="text-2xl font-bold">{myScore.correct_answers}/{myScore.total_questions}</p>
            </div>
          </div>
        )}
      </div>

      {/* Leaderboard */}
      {leaderboard.length > 0 && (
        <Card className="mb-6">
          <CardHeader><CardTitle>Leaderboard</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full">
              <thead>
                <tr className="border-b text-sm text-muted-foreground">
                  <th className="text-left py-2 px-2 w-10">Rank</th>
                  <th className="text-left py-2 px-2">Player</th>
                  <th className="text-center py-2 px-2">Points</th>
                  <th className="text-center py-2 px-2">Correct</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((row, i) => (
                  <tr
                    key={row.user_id}
                    className={cn(
                      "border-b",
                      row.user_id === userId && "bg-primary/5 font-medium"
                    )}
                  >
                    <td className="py-2 px-2 text-sm">#{i + 1}</td>
                    <td className="py-2 px-2">{row.user_name}</td>
                    <td className="py-2 px-2 text-center font-semibold tabular-nums">{row.total_points.toFixed(2)}</td>
                    <td className="py-2 px-2 text-center text-sm text-muted-foreground">
                      {row.correct_answers}/{row.total_questions}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Answer review */}
      {myAnswers.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Your Answers</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {quiz.questions.map((q, i) => {
              const ans = myAnswers.find((a) => a.question_index === i);
              return (
                <div key={q.id} className={cn(
                  "rounded-lg border p-3 text-sm",
                  !ans ? "border-border opacity-60"
                    : ans.is_correct ? "border-green-500/40 bg-green-500/5"
                    : "border-red-500/40 bg-red-500/5"
                )}>
                  <p className="font-medium mb-1">{q.question}</p>
                  {ans ? (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        {ans.is_correct
                          ? <CheckCircle className="h-3.5 w-3.5 text-green-500" />
                          : <XCircle className="h-3.5 w-3.5 text-red-500" />}
                        <span>{ans.selected_option}</span>
                        {!ans.is_correct && (
                          <span className="text-muted-foreground ml-1">· correct: {q.correctAnswer}</span>
                        )}
                      </div>
                      <span className="font-semibold tabular-nums">+{Number(ans.points_earned).toFixed(2)} pts</span>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">Not answered</p>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <div className="mt-6 flex gap-3">
        <Button asChild variant="outline" className="flex-1">
          <Link to="/">Back to Quizzes</Link>
        </Button>
        <Button asChild className="flex-1">
          <Link to="/dashboard">View Dashboard</Link>
        </Button>
      </div>
    </div>
  );
};

export default LiveQuiz;
