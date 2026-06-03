import { Link } from "react-router-dom";
import { useUser } from "@clerk/clerk-react";
import { useEffect, useState } from "react";
import { fetchQuizzes } from "@/services/quizService";
import { Quiz } from "@/types/quiz";
import { Loader2, ArrowRight, BookOpen, Trophy, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

const Quizzes = () => {
  const { isSignedIn } = useUser();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchQuizzes()
      .then(setQuizzes)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-page">
      {/* Hero */}
      <div className="relative overflow-hidden">
        {/* Gradient orbs */}
        <div className="pointer-events-none absolute -top-40 -left-40 h-[500px] w-[500px] rounded-full bg-indigo-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -top-20 right-0 h-[400px] w-[400px] rounded-full bg-purple-600/20 blur-3xl" />
        <div className="pointer-events-none absolute top-60 left-1/2 h-[300px] w-[300px] -translate-x-1/2 rounded-full bg-fuchsia-600/10 blur-3xl" />

        <div className="relative container mx-auto px-4 pt-16 pb-20">
          <div className="max-w-2xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-4 py-1.5 text-xs font-medium text-indigo-500 dark:text-indigo-300 mb-6">
              <Zap className="h-3 w-3" />
              Cricket Knowledge Arena
            </div>

            <h1 className="text-5xl md:text-6xl font-extrabold text-foreground mb-4 leading-tight tracking-tight">
              Test Your{" "}
              <span className="bg-gradient-to-r from-indigo-500 via-purple-500 to-fuchsia-500 bg-clip-text text-transparent">
                Cricket IQ
              </span>
            </h1>
            <p className="text-lg text-muted-foreground mb-8">
              Challenge yourself with hand-crafted quizzes. Compete on the leaderboard. Prove you know cricket.
            </p>

            <div className="flex items-center justify-center gap-8 text-sm">
              <div className="flex items-center gap-2 text-muted-foreground">
                <BookOpen className="h-4 w-4 text-indigo-500" />
                <span><span className="text-foreground font-semibold">{quizzes.length}</span> Quizzes</span>
              </div>
              <div className="w-px h-4 bg-border" />
              <div className="flex items-center gap-2 text-muted-foreground">
                <Trophy className="h-4 w-4 text-yellow-500" />
                <span>Live Leaderboards</span>
              </div>
              <div className="w-px h-4 bg-border" />
              <div className="flex items-center gap-2 text-muted-foreground">
                <Zap className="h-4 w-4 text-fuchsia-500" />
                <span>Timed Quizzes</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {!isSignedIn && (
        <div className="container mx-auto px-4 -mt-4 mb-6">
          <div className="flex items-center gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-600 dark:text-amber-300 max-w-xl mx-auto justify-center">
            <Trophy className="h-4 w-4 shrink-0" />
            Sign up to save scores and appear on leaderboards
          </div>
        </div>
      )}

      <div className="container mx-auto px-4 pb-20">
        {quizzes.length === 0 ? (
          <div className="text-center py-24 text-muted-foreground">No quizzes available yet.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {quizzes.map((quiz, idx) => (
              <QuizCard key={quiz.id} quiz={quiz} idx={idx} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const GRADIENT_COMBOS = [
  "from-indigo-600 to-purple-600",
  "from-purple-600 to-fuchsia-600",
  "from-fuchsia-600 to-pink-600",
  "from-blue-600 to-indigo-600",
  "from-violet-600 to-purple-600",
];

const QuizCard = ({ quiz, idx }: { quiz: Quiz; idx: number }) => {
  const gradient = GRADIENT_COMBOS[idx % GRADIENT_COMBOS.length];

  return (
    <Link to={`/quiz/${quiz.id}`} className="group block">
      <div className="relative rounded-2xl overflow-hidden border border-border bg-page-card transition-all duration-300 hover:border-indigo-500/30 hover:shadow-2xl hover:shadow-indigo-500/10 hover:-translate-y-1 h-full flex flex-col">

        {quiz.image ? (
          <div className="relative aspect-[16/9] overflow-hidden">
            <img
              src={quiz.image}
              alt={quiz.title}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-page-card via-page-card/40 to-transparent" />
            <div className="absolute top-3 left-3">
              <span className={cn(
                "inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold text-white bg-gradient-to-r shadow-lg",
                gradient
              )}>
                {quiz.category}
              </span>
            </div>
          </div>
        ) : (
          <div className={cn("relative h-32 bg-gradient-to-br flex items-center justify-center", gradient)}>
            <BookOpen className="h-10 w-10 text-white/30" />
            <div className="absolute top-3 left-3">
              <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold text-white bg-white/20 backdrop-blur-sm">
                {quiz.category}
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-col flex-1 p-5">
          <h3 className="text-lg font-bold text-foreground mb-1.5 group-hover:text-indigo-500 dark:group-hover:text-indigo-300 transition-colors">
            {quiz.title}
          </h3>
          <p className="text-sm text-muted-foreground leading-relaxed flex-1 line-clamp-2">
            {quiz.description}
          </p>

          <div className="flex items-center justify-between mt-4 pt-4 border-t border-border">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <BookOpen className="h-3.5 w-3.5" />
              {quiz.questions.length} questions
            </div>
            <div className="flex items-center gap-1 text-xs font-medium text-indigo-500 dark:text-indigo-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">
              Start Quiz
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
};

export default Quizzes;
