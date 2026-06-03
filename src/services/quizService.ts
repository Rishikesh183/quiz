import { supabase } from "@/lib/supabase";
import { Quiz, QuizQuestion } from "@/types/quiz";

export const fetchQuizzes = async (): Promise<Quiz[]> => {
  const { data: quizRows, error: quizError } = await supabase
    .from("quizzes")
    .select("*")
    .order("created_at", { ascending: false });

  if (quizError) throw quizError;

  const { data: questionRows, error: qError } = await supabase
    .from("quiz_questions")
    .select("*");

  if (qError) throw qError;

  return (quizRows ?? []).map((quiz) => ({
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    image: quiz.image,
    category: quiz.category,
    questions: (questionRows ?? [])
      .filter((q) => q.quiz_id === quiz.id)
      .map((q) => ({
        id: q.id,
        question: q.question,
        options: q.options,
        correctAnswer: q.correct_answer,
      })) as QuizQuestion[],
  }));
};

export const fetchQuizById = async (id: string): Promise<Quiz | undefined> => {
  const { data: quiz, error: quizError } = await supabase
    .from("quizzes")
    .select("*")
    .eq("id", id)
    .single();

  if (quizError) return undefined;

  const { data: questions, error: qError } = await supabase
    .from("quiz_questions")
    .select("*")
    .eq("quiz_id", id);

  if (qError) return undefined;

  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    image: quiz.image,
    category: quiz.category,
    questions: (questions ?? []).map((q) => ({
      id: q.id,
      question: q.question,
      options: q.options,
      correctAnswer: q.correct_answer,
    })),
  };
};

export const createQuiz = async (
  quiz: Omit<Quiz, "id">,
  userId: string
): Promise<string> => {
  const { data: quizRow, error: quizError } = await supabase
    .from("quizzes")
    .insert({
      title: quiz.title,
      description: quiz.description,
      image: quiz.image || null,
      category: quiz.category,
      created_by: userId,
    })
    .select("id")
    .single();

  if (quizError) throw quizError;

  const quizId = quizRow.id;

  const questionInserts = quiz.questions.map((q) => ({
    quiz_id: quizId,
    question: q.question,
    options: q.options,
    correct_answer: q.correctAnswer,
  }));

  const { error: qError } = await supabase
    .from("quiz_questions")
    .insert(questionInserts);

  if (qError) throw qError;

  return quizId;
};

export const deleteQuiz = async (quizId: string): Promise<void> => {
  const { error } = await supabase.from("quizzes").delete().eq("id", quizId);
  if (error) throw error;
};
