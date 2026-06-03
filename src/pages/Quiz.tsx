import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useUser } from "@clerk/clerk-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Loader2, ArrowLeft, ArrowRight, Clock, CheckCircle, XCircle, AlertTriangle } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { fetchQuizById } from "@/services/quizService";
import { saveQuizResult, hasUserPlayedQuiz } from "@/services/scoreService";
import { Quiz as QuizType, QuizResult } from "@/types/quiz";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

const formatTime = (seconds: number) => {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
};

const ADMIN_IDS = (import.meta.env.VITE_ADMIN_USER_IDS as string | undefined)
  ?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];

const Quiz = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();
  const { user, isSignedIn } = useUser();
  const isAdmin = isSignedIn && user ? ADMIN_IDS.includes(user.id) : false;

  const [quiz, setQuiz] = useState<QuizType | undefined>();
  const [loading, setLoading] = useState(true);
  const [alreadyPlayed, setAlreadyPlayed] = useState(false);

  // exam state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [saving, setSaving] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // load quiz + check already played
  useEffect(() => {
    if (!quizId) return;
    const load = async () => {
      const q = await fetchQuizById(quizId);
      if (!q) {
        toast({ title: "Quiz not found", variant: "destructive" });
        navigate("/");
        return;
      }
      setQuiz(q);

      if (isSignedIn && user) {
        const adminCheck = ADMIN_IDS.includes(user.id);
        const played = await hasUserPlayedQuiz(user.id, quizId, adminCheck);
        setAlreadyPlayed(played);
      }
      setLoading(false);
    };
    load();
  }, [quizId, navigate, isSignedIn, user]);

  // timer — start once loaded, stop on submit
  useEffect(() => {
    if (!loading && !submitted && !alreadyPlayed) {
      timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [loading, submitted, alreadyPlayed]);

  const handleSubmit = useCallback(async () => {
    if (!quiz) return;
    if (timerRef.current) clearInterval(timerRef.current);
    setSubmitted(true);

    if (isSignedIn && user) {
      setSaving(true);
      const score = quiz.questions.reduce(
        (acc, q, i) => acc + (answers[i] === q.correctAnswer ? 1 : 0),
        0
      );
      const result: QuizResult = {
        quizId: quiz.id,
        quizTitle: quiz.title,
        score,
        totalQuestions: quiz.questions.length,
        date: new Date().toISOString(),
        timeTaken: elapsed,
      };
      const userName =
        user.fullName ||
        user.username ||
        user.primaryEmailAddress?.emailAddress ||
        "Anonymous";
      try {
        await saveQuizResult(user.id, userName, result, isAdmin);
      } catch {
        toast({ title: "Failed to save score", variant: "destructive" });
      } finally {
        setSaving(false);
      }
    }
  }, [quiz, answers, elapsed, isSignedIn, user]);

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!quiz) return null;

  // ── Already played screen ──────────────────────────────────────────────────
  if (alreadyPlayed) {
    return (
      <div className="flex h-[60vh] items-center justify-center px-4">
        <Card className="max-w-md w-full text-center">
          <CardHeader>
            <div className="flex justify-center mb-2">
              <AlertTriangle className="h-12 w-12 text-amber-500" />
            </div>
            <CardTitle className="text-2xl">Already Played</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">
              You've already completed <span className="font-medium text-foreground">{quiz.title}</span>. Each quiz can only be played once.
            </p>
            <div className="flex flex-col gap-2">
              <Button onClick={() => navigate("/")}>Browse Other Quizzes</Button>
              <Button variant="outline" onClick={() => navigate("/dashboard")}>View Dashboard</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const totalQ = quiz.questions.length;
  const answeredCount = Object.keys(answers).length;
  const currentQ = quiz.questions[currentIndex];

  // ── Results screen ─────────────────────────────────────────────────────────
  if (submitted) {
    const score = quiz.questions.reduce(
      (acc, q, i) => acc + (answers[i] === q.correctAnswer ? 1 : 0),
      0
    );
    const percentage = Math.round((score / totalQ) * 100);

    return (
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-bold mb-1">{quiz.title}</h1>
          <p className="text-muted-foreground">Results</p>
        </div>

        {saving && (
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground mb-4">
            <Loader2 className="h-4 w-4 animate-spin" /> Saving your score...
          </div>
        )}

        {/* Score card */}
        <Card className="mb-6">
          <CardContent className="pt-8 pb-6">
            <div className="text-center mb-6">
              <div className="text-7xl font-bold mb-2 bg-quiz-gradient bg-clip-text text-transparent">
                {score}/{totalQ}
              </div>
              <p className="text-2xl font-medium">{percentage}%</p>
              <p className="text-muted-foreground mt-1">Time: {formatTime(elapsed)}</p>
            </div>
            <Progress value={percentage} className="h-3 mb-3" />
            <div className="flex justify-center">
              {percentage >= 70 ? (
                <div className="flex items-center gap-2 text-green-600 font-medium">
                  <CheckCircle className="h-5 w-5" /> Great job! You passed.
                </div>
              ) : (
                <div className="flex items-center gap-2 text-amber-600 font-medium">
                  <XCircle className="h-5 w-5" /> Study more and try a different quiz.
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Answer review */}
        <div className="space-y-4 mb-6">
          <h2 className="text-xl font-semibold">Answer Review</h2>
          {quiz.questions.map((q, i) => {
            const userAns = answers[i];
            const correct = userAns === q.correctAnswer;
            return (
              <Card key={i} className={cn("border-l-4", correct ? "border-l-green-500" : "border-l-red-500")}>
                <CardContent className="pt-4 pb-4">
                  <p className="font-medium mb-3">
                    <span className="text-muted-foreground mr-2">Q{i + 1}.</span>
                    {q.question}
                  </p>
                  <div className="space-y-1 text-sm">
                    {q.options.map((opt) => {
                      const isCorrect = opt === q.correctAnswer;
                      const isUser = opt === userAns;
                      return (
                        <div
                          key={opt}
                          className={cn(
                            "flex items-center gap-2 px-3 py-2 rounded-md",
                            isCorrect && "bg-green-50 text-green-800",
                            isUser && !isCorrect && "bg-red-50 text-red-800"
                          )}
                        >
                          {isCorrect ? (
                            <CheckCircle className="h-4 w-4 text-green-600 shrink-0" />
                          ) : isUser ? (
                            <XCircle className="h-4 w-4 text-red-500 shrink-0" />
                          ) : (
                            <span className="h-4 w-4 shrink-0" />
                          )}
                          {opt}
                          {isCorrect && <span className="ml-auto text-xs font-medium text-green-700">Correct</span>}
                          {isUser && !isCorrect && <span className="ml-auto text-xs font-medium text-red-600">Your answer</span>}
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="flex gap-3">
          <Button variant="outline" onClick={() => navigate("/")} className="flex-1">Browse Quizzes</Button>
          <Button onClick={() => navigate("/dashboard")} className="flex-1">View Dashboard</Button>
        </div>
      </div>
    );
  }

  // ── Exam UI ────────────────────────────────────────────────────────────────
  const progress = (answeredCount / totalQ) * 100;

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)]">
      {/* Top bar */}
      <div className="border-b bg-background px-4 py-3 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Button variant="ghost" size="sm" onClick={() => navigate("/")} className="shrink-0">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="font-semibold truncate">{quiz.title}</h1>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <div className="flex items-center gap-1.5 text-sm font-mono font-medium">
            <Clock className="h-4 w-4 text-muted-foreground" />
            {formatTime(elapsed)}
          </div>
          <span className="text-sm text-muted-foreground">{answeredCount}/{totalQ} answered</span>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" disabled={answeredCount === 0}>Submit</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Submit Quiz?</AlertDialogTitle>
                <AlertDialogDescription>
                  {answeredCount < totalQ
                    ? `You have ${totalQ - answeredCount} unanswered question${totalQ - answeredCount !== 1 ? "s" : ""}. Submit anyway?`
                    : "All questions answered. Ready to submit?"}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Continue</AlertDialogCancel>
                <AlertDialogAction onClick={handleSubmit}>Submit</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {/* Progress bar */}
      <Progress value={progress} className="h-1 rounded-none shrink-0" />

      {/* Body: sidebar + question */}
      <div className="flex flex-1 overflow-hidden">

        {/* Sidebar */}
        <aside className="w-52 border-r bg-muted/30 overflow-y-auto shrink-0 p-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Questions</p>
          <div className="grid grid-cols-4 gap-1.5 mb-4">
            {quiz.questions.map((_, i) => {
              const answered = i in answers;
              const active = i === currentIndex;
              return (
                <button
                  key={i}
                  onClick={() => setCurrentIndex(i)}
                  className={cn(
                    "h-8 w-8 rounded text-xs font-medium transition-colors",
                    active && "ring-2 ring-primary ring-offset-1",
                    answered
                      ? "bg-primary text-primary-foreground"
                      : "bg-background border border-border text-muted-foreground hover:border-primary hover:text-primary"
                  )}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>

          <div className="space-y-1 border-t pt-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="h-3 w-3 rounded-sm bg-primary inline-block" /> Answered
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="h-3 w-3 rounded-sm bg-background border border-border inline-block" /> Not answered
            </div>
          </div>

          {/* Question list with truncated preview */}
          <div className="mt-4 space-y-1 border-t pt-3">
            {quiz.questions.map((q, i) => (
              <button
                key={i}
                onClick={() => setCurrentIndex(i)}
                className={cn(
                  "w-full text-left px-2 py-2 rounded text-xs transition-colors",
                  i === currentIndex
                    ? "bg-primary/10 text-primary font-medium"
                    : "hover:bg-muted text-muted-foreground"
                )}
              >
                <span className="font-medium mr-1">{i + 1}.</span>
                <span className="overflow-hidden whitespace-nowrap text-ellipsis block" style={{ maxWidth: "100%" }}>
                  {q.question}
                </span>
              </button>
            ))}
          </div>
        </aside>

        {/* Question area */}
        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-2xl mx-auto">
            <div className="mb-6">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Question {currentIndex + 1} of {totalQ}
              </span>
              <h2 className="text-xl font-semibold mt-2 leading-relaxed">{currentQ.question}</h2>
            </div>

            <RadioGroup
              value={answers[currentIndex] ?? ""}
              onValueChange={(val) => setAnswers((prev) => ({ ...prev, [currentIndex]: val }))}
              className="space-y-3"
            >
              {currentQ.options.map((option, oi) => {
                const selected = answers[currentIndex] === option;
                return (
                  <Label
                    key={oi}
                    htmlFor={`opt-${oi}`}
                    className={cn(
                      "flex items-center gap-4 p-4 rounded-xl border-2 cursor-pointer transition-all",
                      selected
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-primary/50 hover:bg-muted/50"
                    )}
                  >
                    <RadioGroupItem value={option} id={`opt-${oi}`} className="shrink-0" />
                    <span className="text-sm leading-snug">{option}</span>
                  </Label>
                );
              })}
            </RadioGroup>

            {/* Prev / Next */}
            <div className="flex justify-between mt-8">
              <Button
                variant="outline"
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                disabled={currentIndex === 0}
              >
                <ArrowLeft className="h-4 w-4 mr-1" /> Previous
              </Button>
              <Button
                variant="outline"
                onClick={() => setCurrentIndex((i) => Math.min(totalQ - 1, i + 1))}
                disabled={currentIndex === totalQ - 1}
              >
                Next <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default Quiz;
