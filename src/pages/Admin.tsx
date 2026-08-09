import { useUser } from "@clerk/clerk-react";
import { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Plus, Trash2, Save, Upload, FileJson, CheckCircle, XCircle, Radio, ExternalLink } from "lucide-react";
import { createQuiz, fetchQuizzes, deleteQuiz } from "@/services/quizService";
import { createLiveEvent, fetchLiveEvents, deleteLiveEvent, MS_PER_POINT } from "@/services/liveQuizService";
import { Quiz, LiveQuizEvent } from "@/types/quiz";
import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { isAdmin } from "@/lib/admin";

interface QuestionDraft {
  question: string;
  options: [string, string, string, string];
  correctAnswer: string;
}

interface JsonQuizInput {
  title: string;
  description?: string;
  category: string;
  image?: string;
  questions: {
    question: string;
    options: string[];
    correctAnswer: string;
  }[];
}

interface ParseResult {
  valid: JsonQuizInput[];
  errors: string[];
}

const MIN_LIVE_DURATION_SEC = 5;
const MAX_LIVE_DURATION_SEC = 300;

const emptyQuestion = (): QuestionDraft => ({
  question: "",
  options: ["", "", "", ""],
  correctAnswer: "",
});

const validateJsonQuizzes = (raw: unknown): ParseResult => {
  const errors: string[] = [];
  const valid: JsonQuizInput[] = [];

  const arr = Array.isArray(raw) ? raw : [raw];

  arr.forEach((item: unknown, i: number) => {
    const prefix = `Quiz ${i + 1}`;
    if (typeof item !== "object" || item === null) {
      errors.push(`${prefix}: not an object`);
      return;
    }
    const q = item as Record<string, unknown>;
    if (!q.title || typeof q.title !== "string") {
      errors.push(`${prefix}: missing or invalid "title"`);
      return;
    }
    if (!q.category || typeof q.category !== "string") {
      errors.push(`${prefix}: missing or invalid "category"`);
      return;
    }
    if (!Array.isArray(q.questions) || q.questions.length === 0) {
      errors.push(`${prefix}: "questions" must be a non-empty array`);
      return;
    }
    const qErrors: string[] = [];
    (q.questions as unknown[]).forEach((question: unknown, qi: number) => {
      const qp = `${prefix} Q${qi + 1}`;
      if (typeof question !== "object" || question === null) {
        qErrors.push(`${qp}: not an object`);
        return;
      }
      const qobj = question as Record<string, unknown>;
      if (!qobj.question || typeof qobj.question !== "string") qErrors.push(`${qp}: missing "question"`);
      if (!Array.isArray(qobj.options) || qobj.options.length !== 4) qErrors.push(`${qp}: "options" must be array of 4`);
      if (!qobj.correctAnswer || typeof qobj.correctAnswer !== "string") qErrors.push(`${qp}: missing "correctAnswer"`);
      if (
        Array.isArray(qobj.options) &&
        typeof qobj.correctAnswer === "string" &&
        !qobj.options.includes(qobj.correctAnswer)
      ) {
        qErrors.push(`${qp}: "correctAnswer" not in options`);
      }
    });
    if (qErrors.length > 0) {
      errors.push(...qErrors);
      return;
    }
    valid.push(q as unknown as JsonQuizInput);
  });

  return { valid, errors };
};

const Admin = () => {
  const { user, isLoaded } = useUser();
  const navigate = useNavigate();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loadingQuizzes, setLoadingQuizzes] = useState(true);
  const [saving, setSaving] = useState(false);

  // Live quiz state
  const [liveEvents, setLiveEvents] = useState<LiveQuizEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [liveQuizId, setLiveQuizId] = useState("");
  const [liveScheduledAt, setLiveScheduledAt] = useState("");
  const [liveDurationSec, setLiveDurationSec] = useState("10");
  const [savingLive, setSavingLive] = useState(false);

  // Manual form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [image, setImage] = useState("");
  const [questions, setQuestions] = useState<QuestionDraft[]>([emptyQuestion()]);

  // JSON import state
  const [jsonText, setJsonText] = useState("");
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [importingSaving, setImportingSaving] = useState(false);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isAdmin(user?.id)) {
      navigate("/");
      return;
    }
    fetchQuizzes()
      .then(setQuizzes)
      .finally(() => setLoadingQuizzes(false));
    fetchLiveEvents()
      .then(setLiveEvents)
      .finally(() => setLoadingEvents(false));
  }, [user, isLoaded, navigate]);

  if (!isLoaded) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAdmin(user?.id)) return null;

  // --- Manual form handlers ---
  const addQuestion = () => setQuestions((prev) => [...prev, emptyQuestion()]);

  const removeQuestion = (i: number) =>
    setQuestions((prev) => prev.filter((_, idx) => idx !== i));

  const updateQuestion = (i: number, field: keyof QuestionDraft, value: string) =>
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === i ? { ...q, [field]: value } : q))
    );

  const updateOption = (qi: number, oi: number, value: string) =>
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qi
          ? { ...q, options: q.options.map((o, oidx) => (oidx === oi ? value : o)) as [string, string, string, string] }
          : q
      )
    );

  const handleSave = async () => {
    if (!title || !category || questions.length === 0) {
      toast({ title: "Fill in title, category, and at least one question", variant: "destructive" });
      return;
    }
    for (const q of questions) {
      if (!q.question || q.options.some((o) => !o) || !q.correctAnswer) {
        toast({ title: "Every question needs text, 4 options, and a correct answer", variant: "destructive" });
        return;
      }
      if (!q.options.includes(q.correctAnswer)) {
        toast({ title: "Correct answer must match one of the 4 options", variant: "destructive" });
        return;
      }
    }
    setSaving(true);
    try {
      await createQuiz(
        {
          title,
          description,
          category,
          image: image || undefined,
          questions: questions.map((q, i) => ({
            id: `q-${i}`,
            question: q.question,
            options: q.options,
            correctAnswer: q.correctAnswer,
          })),
        },
        user.id
      );
      toast({ title: "Quiz created successfully!" });
      setTitle(""); setDescription(""); setCategory(""); setImage("");
      setQuestions([emptyQuestion()]);
      setQuizzes(await fetchQuizzes());
    } catch (e) {
      console.error(e);
      toast({ title: "Failed to create quiz", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  // --- JSON import handlers ---
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      setJsonText(text);
      tryParse(text);
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const tryParse = (text: string) => {
    try {
      const parsed = JSON.parse(text);
      setParseResult(validateJsonQuizzes(parsed));
    } catch (e) {
      setParseResult({ valid: [], errors: [`JSON parse error: ${(e as Error).message}`] });
    }
  };

  const handleJsonTextChange = (text: string) => {
    setJsonText(text);
    if (text.trim()) tryParse(text);
    else setParseResult(null);
  };

  const handleImport = async () => {
    if (!parseResult || parseResult.valid.length === 0) return;
    setImportingSaving(true);
    let created = 0;
    let failed = 0;
    for (const quiz of parseResult.valid) {
      try {
        await createQuiz(
          {
            title: quiz.title,
            description: quiz.description ?? "",
            category: quiz.category,
            image: quiz.image,
            questions: quiz.questions.map((q, i) => ({
              id: `q-${i}`,
              question: q.question,
              options: q.options as [string, string, string, string],
              correctAnswer: q.correctAnswer,
            })),
          },
          user.id
        );
        created++;
      } catch (e) {
        console.error(e);
        failed++;
      }
    }
    toast({
      title: `Imported ${created} quiz${created !== 1 ? "zes" : ""}${failed > 0 ? `, ${failed} failed` : ""}`,
      variant: failed > 0 ? "destructive" : "default",
    });
    setJsonText("");
    setParseResult(null);
    setQuizzes(await fetchQuizzes());
    setImportingSaving(false);
  };

  // --- Live quiz handlers ---
  const handleScheduleLive = async () => {
    if (!liveQuizId || !liveScheduledAt) {
      toast({ title: "Select a quiz and scheduled time", variant: "destructive" });
      return;
    }
    const durationSec = parseInt(liveDurationSec, 10);
    if (isNaN(durationSec) || durationSec < MIN_LIVE_DURATION_SEC || durationSec > MAX_LIVE_DURATION_SEC) {
      toast({ title: `Duration must be between ${MIN_LIVE_DURATION_SEC} and ${MAX_LIVE_DURATION_SEC} seconds`, variant: "destructive" });
      return;
    }
    const quiz = quizzes.find((q) => q.id === liveQuizId);
    if (!quiz) return;
    setSavingLive(true);
    try {
      await createLiveEvent(
        quiz.id,
        quiz.title,
        new Date(liveScheduledAt),
        durationSec * 1000,
        user!.id
      );
      toast({ title: "Live quiz scheduled!" });
      setLiveQuizId("");
      setLiveScheduledAt("");
      setLiveDurationSec("10");
      setLiveEvents(await fetchLiveEvents());
    } catch (e) {
      console.error(e);
      toast({ title: "Failed to schedule live quiz", variant: "destructive" });
    } finally {
      setSavingLive(false);
    }
  };

  const handleDeleteLiveEvent = async (eventId: string) => {
    try {
      await deleteLiveEvent(eventId);
      setLiveEvents((prev) => prev.filter((e) => e.id !== eventId));
      toast({ title: "Live event deleted" });
    } catch (e) {
      console.error(e);
      toast({ title: "Failed to delete event", variant: "destructive" });
    }
  };

  const statusBadge = (status: LiveQuizEvent["status"]) => {
    const map = {
      scheduled: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
      active: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
      completed: "bg-muted text-muted-foreground",
    };
    return (
      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${map[status]}`}>
        {status}
      </span>
    );
  };

  // --- Delete ---
  const handleDelete = async (quizId: string) => {
    try {
      await deleteQuiz(quizId);
      setQuizzes((prev) => prev.filter((q) => q.id !== quizId));
      toast({ title: "Quiz deleted" });
    } catch (e) {
      console.error(e);
      toast({ title: "Failed to delete quiz", variant: "destructive" });
    }
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <h1 className="text-3xl font-bold mb-2">Admin Panel</h1>
      <p className="text-muted-foreground mb-8">Manage quizzes</p>

      {/* Existing quizzes */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle>Existing Quizzes ({quizzes.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loadingQuizzes ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : quizzes.length === 0 ? (
            <p className="text-muted-foreground">No quizzes yet.</p>
          ) : (
            <div className="space-y-2">
              {quizzes.map((q) => (
                <div key={q.id} className="flex items-center justify-between border rounded-md px-4 py-3">
                  <div>
                    <p className="font-medium">{q.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {q.category} · {q.questions.length} questions
                    </p>
                  </div>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete "{q.title}"?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Permanently deletes quiz and all questions. Cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => handleDelete(q.id)}>Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create tabs */}
      <Tabs defaultValue="manual">
        <TabsList className="mb-6">
          <TabsTrigger value="manual">Manual</TabsTrigger>
          <TabsTrigger value="json">Import JSON</TabsTrigger>
          <TabsTrigger value="live" className="flex items-center gap-1.5">
            <Radio className="h-3.5 w-3.5" /> Live Quiz
          </TabsTrigger>
        </TabsList>

        {/* Manual form */}
        <TabsContent value="manual">
          <Card>
            <CardHeader>
              <CardTitle>Create New Quiz</CardTitle>
              <CardDescription>Fill in details and add questions one by one</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="title">Title *</Label>
                  <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. T20 Trivia" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category">Category *</Label>
                  <Input id="category" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. T20-Cricket" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Brief description" rows={2} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="image">Cover Image URL (optional)</Label>
                <Input id="image" value={image} onChange={(e) => setImage(e.target.value)} placeholder="https://..." />
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">Questions ({questions.length})</h3>
                  <Button type="button" variant="outline" size="sm" onClick={addQuestion}>
                    <Plus className="h-4 w-4 mr-1" /> Add Question
                  </Button>
                </div>
                {questions.map((q, qi) => (
                  <Card key={qi} className="border-dashed">
                    <CardHeader className="pb-2 flex flex-row items-center justify-between">
                      <CardTitle className="text-base">Question {qi + 1}</CardTitle>
                      {questions.length > 1 && (
                        <Button type="button" variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => removeQuestion(qi)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="space-y-2">
                        <Label>Question Text *</Label>
                        <Textarea value={q.question} onChange={(e) => updateQuestion(qi, "question", e.target.value)} placeholder="Enter the question" rows={2} />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {q.options.map((opt, oi) => (
                          <div key={oi} className="space-y-1">
                            <Label className="text-xs">Option {oi + 1}</Label>
                            <Input value={opt} onChange={(e) => updateOption(qi, oi, e.target.value)} placeholder={`Option ${oi + 1}`} />
                          </div>
                        ))}
                      </div>
                      <div className="space-y-2">
                        <Label>Correct Answer * (must match one option exactly)</Label>
                        <Input value={q.correctAnswer} onChange={(e) => updateQuestion(qi, "correctAnswer", e.target.value)} placeholder="Type the correct answer exactly as above" />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <Button onClick={handleSave} disabled={saving} className="w-full">
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                {saving ? "Saving..." : "Save Quiz"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Live quiz scheduling */}
        <TabsContent value="live">
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Radio className="h-5 w-5 text-green-500" /> Schedule Live Quiz
              </CardTitle>
              <CardDescription>
                Pick a quiz, set a time and question duration. All players answer simultaneously with speed-based scoring.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Quiz *</Label>
                <Select value={liveQuizId} onValueChange={setLiveQuizId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a quiz" />
                  </SelectTrigger>
                  <SelectContent>
                    {quizzes.map((q) => (
                      <SelectItem key={q.id} value={q.id}>
                        {q.title} ({q.questions.length} questions)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="liveTime">Scheduled At *</Label>
                  <Input
                    id="liveTime"
                    type="datetime-local"
                    value={liveScheduledAt}
                    onChange={(e) => setLiveScheduledAt(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="liveDuration">Seconds Per Question *</Label>
                  <Input
                    id="liveDuration"
                    type="number"
                    min={MIN_LIVE_DURATION_SEC}
                    max={MAX_LIVE_DURATION_SEC}
                    value={liveDurationSec}
                    onChange={(e) => setLiveDurationSec(e.target.value)}
                    placeholder="10"
                  />
                  <p className="text-xs text-muted-foreground">
                    Max points per question: {liveDurationSec ? (parseInt(liveDurationSec) * 1000) / MS_PER_POINT : "—"}
                  </p>
                </div>
              </div>
              <Button onClick={handleScheduleLive} disabled={savingLive} className="w-full">
                {savingLive ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Radio className="h-4 w-4 mr-2" />}
                {savingLive ? "Scheduling..." : "Schedule Live Quiz"}
              </Button>
            </CardContent>
          </Card>

          {/* Existing live events */}
          <Card>
            <CardHeader>
              <CardTitle>Live Events ({liveEvents.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {loadingEvents ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : liveEvents.length === 0 ? (
                <p className="text-muted-foreground">No live events yet.</p>
              ) : (
                <div className="space-y-2">
                  {liveEvents.map((evt) => (
                    <div key={evt.id} className="flex items-center justify-between border rounded-md px-4 py-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <p className="font-medium">{evt.quiz_title}</p>
                          {statusBadge(evt.status)}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {new Date(evt.scheduled_at).toLocaleString()} · {evt.question_duration_ms / 1000}s/question
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {evt.status !== "completed" && (
                          <Button variant="outline" size="sm" asChild>
                            <Link to={`/live-control/${evt.id}`}>
                              <ExternalLink className="h-4 w-4 mr-1" /> Control
                            </Link>
                          </Button>
                        )}
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete live event?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Deletes event and all answers/scores. Cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDeleteLiveEvent(evt.id)}>Delete</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* JSON import */}
        <TabsContent value="json">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileJson className="h-5 w-5" /> Import from JSON
              </CardTitle>
              <CardDescription>
                Upload a .json file or paste JSON directly. Single quiz or array of quizzes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">

              {/* Format reference */}
              <div className="rounded-md bg-muted p-4 text-sm">
                <p className="font-medium mb-2">Expected format:</p>
                <pre className="overflow-x-auto text-xs leading-relaxed">{`[
  {
    "title": "T20 Trivia",
    "description": "Optional description",
    "category": "T20-Cricket",
    "image": "https://... (optional)",
    "questions": [
      {
        "question": "Who hit the first T20 six?",
        "options": ["Gayle", "McCullum", "Dhoni", "Gilchrist"],
        "correctAnswer": "McCullum"
      }
    ]
  }
]`}</pre>
              </div>

              {/* File upload */}
              <div className="space-y-2">
                <Label>Upload .json file</Label>
                <div className="flex gap-2">
                  <input ref={fileInputRef} type="file" accept=".json,application/json" className="hidden" onChange={handleFileUpload} />
                  <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
                    <Upload className="h-4 w-4 mr-2" /> Choose File
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex-1 border-t" />
                <span className="text-xs text-muted-foreground">or paste JSON</span>
                <div className="flex-1 border-t" />
              </div>

              {/* Paste area */}
              <div className="space-y-2">
                <Label>Paste JSON</Label>
                <Textarea
                  value={jsonText}
                  onChange={(e) => handleJsonTextChange(e.target.value)}
                  placeholder='[{ "title": "...", "category": "...", "questions": [...] }]'
                  rows={10}
                  className="font-mono text-sm"
                />
              </div>

              {/* Validation result */}
              {parseResult && (
                <div className="space-y-2">
                  {parseResult.valid.length > 0 && (
                    <div className="flex items-start gap-2 text-green-700 bg-green-50 border border-green-200 rounded-md p-3">
                      <CheckCircle className="h-4 w-4 mt-0.5 shrink-0" />
                      <div className="text-sm">
                        <p className="font-medium">{parseResult.valid.length} quiz{parseResult.valid.length !== 1 ? "zes" : ""} ready to import:</p>
                        <ul className="mt-1 list-disc list-inside">
                          {parseResult.valid.map((q, i) => (
                            <li key={i}>{q.title} — {q.questions.length} questions</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                  {parseResult.errors.length > 0 && (
                    <div className="flex items-start gap-2 text-red-700 bg-red-50 border border-red-200 rounded-md p-3">
                      <XCircle className="h-4 w-4 mt-0.5 shrink-0" />
                      <div className="text-sm">
                        <p className="font-medium">Validation errors:</p>
                        <ul className="mt-1 list-disc list-inside">
                          {parseResult.errors.map((err, i) => <li key={i}>{err}</li>)}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <Button
                onClick={handleImport}
                disabled={importingSaving || !parseResult || parseResult.valid.length === 0}
                className="w-full"
              >
                {importingSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Upload className="h-4 w-4 mr-2" />}
                {importingSaving
                  ? "Importing..."
                  : parseResult && parseResult.valid.length > 0
                  ? `Import ${parseResult.valid.length} Quiz${parseResult.valid.length !== 1 ? "zes" : ""}`
                  : "Import"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Admin;
