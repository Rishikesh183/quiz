import { useUser } from "@clerk/clerk-react";
import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, Radio, ChevronRight, CheckCircle, Users } from "lucide-react";
import {
  fetchLiveEvent,
  startLiveEvent,
  advanceQuestion,
  subscribeToLiveEvent,
  subscribeToEventAnswers,
  getLiveEventLeaderboard,
} from "@/services/liveQuizService";
import { fetchQuizById } from "@/services/quizService";
import { LiveQuizEvent, LiveQuizScore, Quiz } from "@/types/quiz";
import { useToast } from "@/hooks/use-toast";

const ADMIN_IDS = (import.meta.env.VITE_ADMIN_USER_IDS as string | undefined)
  ?.split(",")
  .map((s) => s.trim())
  .filter(Boolean) ?? [];

const LiveControl = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const { user, isLoaded } = useUser();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [event, setEvent] = useState<LiveQuizEvent | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [leaderboard, setLeaderboard] = useState<LiveQuizScore[]>([]);
  const [answerCount, setAnswerCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  const refreshLeaderboard = useCallback(async () => {
    if (!eventId) return;
    const lb = await getLiveEventLeaderboard(eventId);
    setLeaderboard(lb);
  }, [eventId]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!user || !ADMIN_IDS.includes(user.id)) {
      navigate("/");
      return;
    }
    if (!eventId) return;

    const load = async () => {
      try {
        const [evt] = await Promise.all([fetchLiveEvent(eventId)]);
        setEvent(evt);
        const q = await fetchQuizById(evt.quiz_id);
        setQuiz(q ?? null);
        if (evt.status === "completed") {
          await refreshLeaderboard();
        }
      } finally {
        setLoading(false);
      }
    };
    load();

    const unsubEvent = subscribeToLiveEvent(eventId, (updated) => {
      setEvent(updated);
      if (updated.status === "completed") refreshLeaderboard();
    });

    const unsubAnswers = subscribeToEventAnswers(eventId, () => {
      setAnswerCount((c) => c + 1);
    });

    return () => {
      unsubEvent();
      unsubAnswers();
    };
  }, [isLoaded, user, eventId, navigate, refreshLeaderboard]);

  // Countdown timer for current question
  useEffect(() => {
    if (!event || event.status !== "active" || !event.question_started_at) {
      setTimeLeft(null);
      return;
    }
    const tick = () => {
      const elapsed = Date.now() - new Date(event.question_started_at!).getTime();
      const left = Math.max(0, event.question_duration_ms - elapsed);
      setTimeLeft(left);
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [event]);

  const handleStart = async () => {
    if (!eventId) return;
    setAdvancing(true);
    try {
      await startLiveEvent(eventId);
      setAnswerCount(0);
    } catch {
      toast({ title: "Failed to start event", variant: "destructive" });
    } finally {
      setAdvancing(false);
    }
  };

  const handleNext = async () => {
    if (!event || !quiz || !eventId) return;
    setAdvancing(true);
    try {
      const next = event.current_question_index + 1;
      await advanceQuestion(eventId, next, quiz.questions.length);
      setAnswerCount(0);
      if (next >= quiz.questions.length) {
        await refreshLeaderboard();
      }
    } catch {
      toast({ title: "Failed to advance question", variant: "destructive" });
    } finally {
      setAdvancing(false);
    }
  };

  if (!isLoaded || loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!event || !quiz) return <p className="p-8 text-muted-foreground">Event not found.</p>;

  const currentQ = quiz.questions[event.current_question_index];
  const totalQ = quiz.questions.length;
  const isLast = event.current_question_index >= totalQ - 1;

  return (
    <div className="container mx-auto px-4 py-8 max-w-3xl">
      <div className="flex items-center gap-3 mb-6">
        <Radio className="h-6 w-6 text-green-500 animate-pulse" />
        <div>
          <h1 className="text-2xl font-bold">{event.quiz_title}</h1>
          <p className="text-sm text-muted-foreground">
            Live Control Panel · {event.question_duration_ms / 1000}s/question
          </p>
        </div>
      </div>

      {/* Status card */}
      <Card className="mb-4">
        <CardContent className="pt-6 flex flex-wrap gap-6 items-center">
          <div className="text-center">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Status</p>
            <p className="font-semibold capitalize">{event.status}</p>
          </div>
          <div className="text-center">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Question</p>
            <p className="font-semibold">
              {event.status === "scheduled" ? "—" : `${event.current_question_index + 1} / ${totalQ}`}
            </p>
          </div>
          <div className="text-center">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Time Left</p>
            <p className={`font-semibold tabular-nums ${timeLeft !== null && timeLeft < 3000 ? "text-red-500" : ""}`}>
              {timeLeft !== null ? `${(timeLeft / 1000).toFixed(1)}s` : "—"}
            </p>
          </div>
          <div className="text-center">
            <p className="text-xs text-muted-foreground uppercase tracking-wide flex items-center gap-1">
              <Users className="h-3 w-3" /> Answers
            </p>
            <p className="font-semibold">{answerCount}</p>
          </div>
        </CardContent>
      </Card>

      {/* Current question preview */}
      {event.status === "active" && currentQ && (
        <Card className="mb-4 border-green-500/40">
          <CardHeader>
            <CardTitle className="text-base text-muted-foreground">
              Q{event.current_question_index + 1}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-medium mb-3">{currentQ.question}</p>
            <ul className="space-y-1">
              {currentQ.options.map((opt, i) => (
                <li
                  key={i}
                  className={`text-sm px-3 py-1.5 rounded-md border ${
                    opt === currentQ.correctAnswer
                      ? "border-green-500 bg-green-500/10 text-green-700 dark:text-green-300 font-medium"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {opt}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Actions */}
      <div className="flex gap-3 mb-8">
        {event.status === "scheduled" && (
          <Button onClick={handleStart} disabled={advancing} className="flex-1">
            {advancing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Radio className="h-4 w-4 mr-2" />}
            Start Quiz
          </Button>
        )}
        {event.status === "active" && (
          <Button onClick={handleNext} disabled={advancing} className="flex-1" variant={isLast ? "destructive" : "default"}>
            {advancing ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : isLast ? (
              <CheckCircle className="h-4 w-4 mr-2" />
            ) : (
              <ChevronRight className="h-4 w-4 mr-2" />
            )}
            {isLast ? "End Quiz & Finalize Scores" : `Next Question (Q${event.current_question_index + 2})`}
          </Button>
        )}
        {event.status === "completed" && (
          <div className="flex-1 text-center py-3 rounded-md bg-muted text-muted-foreground text-sm font-medium">
            Quiz completed
          </div>
        )}
      </div>

      {/* Leaderboard (shown after completion) */}
      {event.status === "completed" && leaderboard.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Final Leaderboard</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2 px-2 w-10">Rank</th>
                    <th className="text-left py-2 px-2">Player</th>
                    <th className="text-center py-2 px-2">Points</th>
                    <th className="text-center py-2 px-2">Correct</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((row, i) => (
                    <tr key={row.user_id} className="border-b">
                      <td className="py-2 px-2 text-sm font-medium">#{i + 1}</td>
                      <td className="py-2 px-2">{row.user_name}</td>
                      <td className="py-2 px-2 text-center font-semibold tabular-nums">{row.total_points.toFixed(2)}</td>
                      <td className="py-2 px-2 text-center text-muted-foreground text-sm">
                        {row.correct_answers}/{row.total_questions}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default LiveControl;
