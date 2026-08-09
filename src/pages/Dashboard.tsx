import { useUser } from "@clerk/clerk-react";
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  getUserScores,
  clearUserScores,
  getAllTimeLeaderboard,
  getWeeklyLeaderboard,
  getQuizLeaderboard,
  getAdminScoresLocally,
  clearAdminScoresLocally,
  LeaderboardEntry,
} from "@/services/scoreService";
import {
  getUserLiveScores,
  getLiveEventLeaderboard,
  fetchCompletedLiveEvents,
} from "@/services/liveQuizService";
import { isAdmin } from "@/lib/admin";
import { fetchQuizzes } from "@/services/quizService";
import { QuizResult, Quiz, LiveQuizScore, LiveQuizEvent } from "@/types/quiz";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { format, parseISO } from "date-fns";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Trophy, Medal, Radio } from "lucide-react";

const RankBadge = ({ rank }: { rank: number }) => {
  if (rank === 1) return <Trophy className="h-5 w-5 text-yellow-500" />;
  if (rank === 2) return <Medal className="h-5 w-5 text-gray-400" />;
  if (rank === 3) return <Medal className="h-5 w-5 text-amber-600" />;
  return <span className="text-sm font-medium text-muted-foreground">#{rank}</span>;
};

const LeaderboardTable = ({ entries, currentUserId }: { entries: LeaderboardEntry[]; currentUserId?: string }) => (
  <div className="overflow-x-auto">
    <table className="w-full">
      <thead>
        <tr className="border-b">
          <th className="text-left py-3 px-2 w-12">Rank</th>
          <th className="text-left py-3 px-2">Player</th>
          <th className="text-left py-3 px-2">Quiz</th>
          <th className="text-center py-3 px-2">Score</th>
          <th className="text-center py-3 px-2">%</th>
          <th className="text-center py-3 px-2">Date</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry, index) => (
          <tr
            key={`${entry.user_id}-${entry.created_at}`}
            className={`border-b ${entry.user_id === currentUserId ? "bg-primary/5 font-medium" : ""}`}
          >
            <td className="py-3 px-2">
              <div className="flex items-center justify-center">
                <RankBadge rank={index + 1} />
              </div>
            </td>
            <td className="py-3 px-2">{entry.user_name}</td>
            <td className="py-3 px-2 text-sm text-muted-foreground">{entry.quiz_title}</td>
            <td className="text-center py-3 px-2">
              {entry.score}/{entry.total_questions}
            </td>
            <td className="text-center py-3 px-2">{entry.percentage}%</td>
            <td className="text-center py-3 px-2 text-sm">
              {format(parseISO(entry.created_at), "MMM d, yyyy")}
            </td>
          </tr>
        ))}
        {entries.length === 0 && (
          <tr>
            <td colSpan={6} className="text-center py-12 text-muted-foreground">
              No scores yet. Be the first!
            </td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
);

const Dashboard = () => {
  const { user } = useUser();
  const { toast } = useToast();

  const [results, setResults] = useState<QuizResult[]>([]);
  const [allTimeBoard, setAllTimeBoard] = useState<LeaderboardEntry[]>([]);
  const [weeklyBoard, setWeeklyBoard] = useState<LeaderboardEntry[]>([]);
  const [quizBoard, setQuizBoard] = useState<LeaderboardEntry[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [selectedQuiz, setSelectedQuiz] = useState<string>("");
  const [liveScores, setLiveScores] = useState<LiveQuizScore[]>([]);
  const [liveEvents, setLiveEvents] = useState<LiveQuizEvent[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<string>("");
  const [eventBoard, setEventBoard] = useState<LiveQuizScore[]>([]);
  const [eventBoardLoading, setEventBoardLoading] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const logFail = (label: string) => (e: unknown) => {
        console.error(`[dashboard] ${label} failed`, e);
        toast({ title: `Failed to load ${label}`, variant: "destructive" });
        return [];
      };
      const [allTime, weekly, quizList, eventList] = await Promise.all([
        getAllTimeLeaderboard().catch(logFail("all-time leaderboard")),
        getWeeklyLeaderboard().catch(logFail("weekly leaderboard")),
        fetchQuizzes().catch(logFail("quizzes")),
        fetchCompletedLiveEvents().catch(logFail("live events")),
      ]);
      setAllTimeBoard(allTime);
      setWeeklyBoard(weekly);
      setQuizzes(quizList);
      setLiveEvents(eventList);
      if (quizList.length > 0) {
        setSelectedQuiz(quizList[0].id);
      }
      if (eventList.length > 0) {
        setSelectedEvent(eventList[0].id);
      }
      if (user) {
        const userScores = isAdmin(user.id)
          ? getAdminScoresLocally(user.id)
          : await getUserScores(user.id).catch(() => []);
        const userLiveScores = await getUserLiveScores(user.id).catch(() => []);
        setResults(userScores);
        setLiveScores(userLiveScores);
      }
      setLoading(false);
    };
    load();
  }, [user, toast]);

  useEffect(() => {
    if (!selectedQuiz) return;
    getQuizLeaderboard(selectedQuiz)
      .then(setQuizBoard)
      .catch((e) => {
        console.error("[dashboard] quiz leaderboard failed", e);
        toast({ title: "Failed to load quiz leaderboard", variant: "destructive" });
        setQuizBoard([]);
      });
  }, [selectedQuiz, toast]);

  useEffect(() => {
    if (!selectedEvent) {
      setEventBoard([]);
      return;
    }
    setEventBoardLoading(true);
    getLiveEventLeaderboard(selectedEvent)
      .then(setEventBoard)
      .catch((e) => {
        console.error("[dashboard] arena leaderboard failed", e);
        toast({ title: "Failed to load arena leaderboard", variant: "destructive" });
        setEventBoard([]);
      })
      .finally(() => setEventBoardLoading(false));
  }, [selectedEvent, toast]);

  const handleClearScores = async () => {
    if (!user) return;
    try {
      if (isAdmin(user.id)) {
        clearAdminScoresLocally(user.id);
      } else {
        await clearUserScores(user.id);
      }
      setResults([]);
      toast({ title: "Scores cleared", description: "Your quiz history has been deleted." });
    } catch (e) {
      console.error(e);
      toast({ title: "Failed to clear scores", variant: "destructive" });
    }
  };

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const totalQuizzes = results.length;
  const averageScore =
    totalQuizzes > 0
      ? Math.round(
          results.reduce((acc, r) => acc + (r.score / r.totalQuestions) * 100, 0) / totalQuizzes
        )
      : 0;

  const chartData = results.map((r) => ({
    name: r.quizTitle,
    score: Math.round((r.score / r.totalQuestions) * 100),
  }));

  return (
    <div className="container mx-auto px-4 py-8 max-w-full overflow-x-hidden">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">Your stats & leaderboards</p>
        </div>
        <Link to="/" className="w-full md:w-auto">
          <Button className="w-full md:w-auto">Take a New Quiz</Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 mb-8">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Quizzes Taken</CardDescription>
            <CardTitle className="text-3xl sm:text-4xl">{totalQuizzes}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Average Score</CardDescription>
            <CardTitle className="text-3xl sm:text-4xl">{averageScore}%</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Latest Quiz</CardDescription>
            <CardTitle className="text-lg sm:text-xl truncate">
              {results.length > 0 ? results[0].quizTitle : "No quizzes taken yet"}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="performance" className="w-full">
        <div className="mb-6 -mx-4 px-4 overflow-x-auto md:mx-0 md:px-0">
          <TabsList className="w-max md:w-auto">
            <TabsTrigger value="performance" className="shrink-0">My Performance</TabsTrigger>
            <TabsTrigger value="history" className="shrink-0">My History</TabsTrigger>
            <TabsTrigger value="live" className="flex items-center gap-1.5 shrink-0">
              <Radio className="h-3.5 w-3.5 text-green-500" /> Arena
            </TabsTrigger>
            <TabsTrigger value="weekly" className="shrink-0">Weekly Board</TabsTrigger>
            <TabsTrigger value="alltime" className="shrink-0">All Time Board</TabsTrigger>
            <TabsTrigger value="quizboard" className="shrink-0">Quiz Board</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="performance">
          <Card>
            <CardHeader>
              <CardTitle>Quiz Performance</CardTitle>
              <CardDescription>Your scores across quizzes</CardDescription>
            </CardHeader>
            <CardContent>
              {chartData.length > 0 ? (
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <XAxis dataKey="name" />
                      <YAxis domain={[0, 100]} />
                      <Tooltip />
                      <Bar dataKey="score" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  Take some quizzes to see your performance!
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <CardTitle>Quiz History</CardTitle>
                <CardDescription>Your recent attempts</CardDescription>
              </div>
              {results.length > 0 && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="outline" size="sm">Clear History</Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will permanently delete your quiz history. This action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={handleClearScores}>Delete</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </CardHeader>
            <CardContent>
              {results.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-3 px-2">Quiz Title</th>
                        <th className="text-center py-3 px-2">Score</th>
                        <th className="text-center py-3 px-2">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results.map((result, index) => (
                        <tr key={index} className="border-b">
                          <td className="py-3 px-2">{result.quizTitle}</td>
                          <td className="text-center py-3 px-2">
                            {result.score}/{result.totalQuestions} (
                            {Math.round((result.score / result.totalQuestions) * 100)}%)
                          </td>
                          <td className="text-center py-3 px-2">
                            {format(parseISO(result.date), "MMM d, yyyy")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  No quiz history yet. Take a quiz!
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="live">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Radio className="h-5 w-5 text-green-500" /> Arena Scores
              </CardTitle>
              <CardDescription>Leaderboard for a live event — ranked by answer speed</CardDescription>
            </CardHeader>
            <CardContent>
              {liveEvents.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  No completed live events yet. Join a live event to compete!
                </div>
              ) : (
                <>
                  <div className="mb-4">
                    <Select value={selectedEvent} onValueChange={setSelectedEvent}>
                      <SelectTrigger className="w-full sm:w-80">
                        <SelectValue placeholder="Select a live event" />
                      </SelectTrigger>
                      <SelectContent>
                        {liveEvents.map((e) => (
                          <SelectItem key={e.id} value={e.id}>
                            {e.quiz_title} — {format(parseISO(e.scheduled_at), "MMM d, yyyy")}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {eventBoardLoading ? (
                    <div className="flex justify-center py-12">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b text-sm text-muted-foreground">
                            <th className="text-left py-3 px-2 w-12">Rank</th>
                            <th className="text-left py-3 px-2">Player</th>
                            <th className="text-center py-3 px-2">Points</th>
                            <th className="text-center py-3 px-2">Correct</th>
                          </tr>
                        </thead>
                        <tbody>
                          {eventBoard.map((s, index) => (
                            <tr
                              key={s.id}
                              className={`border-b ${s.user_id === user?.id ? "bg-primary/5 font-medium" : ""}`}
                            >
                              <td className="py-3 px-2">
                                <div className="flex items-center justify-center">
                                  <RankBadge rank={index + 1} />
                                </div>
                              </td>
                              <td className="py-3 px-2">{s.user_name}</td>
                              <td className="py-3 px-2 text-center font-semibold tabular-nums">
                                {Number(s.total_points).toFixed(2)}
                              </td>
                              <td className="py-3 px-2 text-center text-muted-foreground">
                                {s.correct_answers}/{s.total_questions}
                              </td>
                            </tr>
                          ))}
                          {eventBoard.length === 0 && (
                            <tr>
                              <td colSpan={4} className="text-center py-12 text-muted-foreground">
                                No scores recorded for this event.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {liveScores.length > 0 && (
                    <div className="mt-8 border-t pt-6">
                      <h3 className="font-semibold mb-3">My Arena History</h3>
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="border-b text-sm text-muted-foreground">
                              <th className="text-left py-3 px-2">Quiz</th>
                              <th className="text-center py-3 px-2">Points</th>
                              <th className="text-center py-3 px-2">Correct</th>
                              <th className="text-center py-3 px-2">Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {liveScores.map((s) => (
                              <tr key={s.id} className="border-b">
                                <td className="py-3 px-2 font-medium">{s.quiz_title}</td>
                                <td className="py-3 px-2 text-center font-semibold tabular-nums">
                                  {Number(s.total_points).toFixed(2)}
                                </td>
                                <td className="py-3 px-2 text-center text-muted-foreground">
                                  {s.correct_answers}/{s.total_questions}
                                </td>
                                <td className="py-3 px-2 text-center text-sm">
                                  {format(parseISO(s.finished_at), "MMM d, yyyy")}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="weekly">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-yellow-500" />
                Weekly Leaderboard
              </CardTitle>
              <CardDescription>Top scores from the past 7 days</CardDescription>
            </CardHeader>
            <CardContent>
              <LeaderboardTable entries={weeklyBoard} currentUserId={user?.id} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="alltime">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-yellow-500" />
                All Time Leaderboard
              </CardTitle>
              <CardDescription>Best scores ever recorded</CardDescription>
            </CardHeader>
            <CardContent>
              <LeaderboardTable entries={allTimeBoard} currentUserId={user?.id} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="quizboard">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-yellow-500" />
                Quiz Leaderboard
              </CardTitle>
              <CardDescription>Top scores for a specific quiz</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-4">
                <Select value={selectedQuiz} onValueChange={setSelectedQuiz}>
                  <SelectTrigger className="w-full sm:w-64">
                    <SelectValue placeholder="Select a quiz" />
                  </SelectTrigger>
                  <SelectContent>
                    {quizzes.map((q) => (
                      <SelectItem key={q.id} value={q.id}>
                        {q.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <LeaderboardTable entries={quizBoard} currentUserId={user?.id} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Dashboard;
