import { setLessonCompleted } from '@/server/course-service';
import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { lessonAccess } from '@/server/lesson-qa-service';
import type { LessonQuiz, QuizAttempt, QuizDraftQuestion, QuizQuestion, QuizResult } from '@/types/course';

/** Note minimale pour réussir un quiz, en pourcentage. */
export const QUIZ_PASS_PERCENT = 70;
const MAX_QUESTIONS = 20;

type QuestionRow = { id: string; prompt: string; options: string[]; correct_index: number; explanation: string };
type ResultRow = { best_score: number; last_score: number; total: number; attempts: number; last_at: string | Date };

const passes = (score: number, total: number) => total > 0 && score * 100 >= total * QUIZ_PASS_PERCENT;
const mapResult = (row: ResultRow): QuizResult => ({
  bestScore: Number(row.best_score), lastScore: Number(row.last_score), total: Number(row.total), attempts: Number(row.attempts),
  passed: passes(Number(row.best_score), Number(row.total)), lastAt: new Date(row.last_at).toISOString(),
});

async function loadQuestions(lessonId: string) {
  return await database().query('SELECT id, prompt, options, correct_index, explanation FROM lesson_quiz_questions WHERE lesson_id = $1 ORDER BY position', [lessonId]) as QuestionRow[];
}

/** Quiz d’une leçon. Les apprenants ne reçoivent ni les bonnes réponses ni les explications. */
export async function getLessonQuiz(userId: string, lessonId: string): Promise<LessonQuiz> {
  const access = await lessonAccess(userId, lessonId);
  const [rows, results] = await Promise.all([
    loadQuestions(lessonId),
    database().query('SELECT best_score, last_score, total, attempts, last_at FROM lesson_quiz_results WHERE lesson_id = $1 AND user_id = $2', [lessonId, userId]),
  ]) as [QuestionRow[], ResultRow[]];
  const questions = rows.map((row): QuizQuestion => access.isCreator
    ? { id: row.id, prompt: row.prompt, options: row.options, correctIndex: Number(row.correct_index), explanation: row.explanation }
    : { id: row.id, prompt: row.prompt, options: row.options });
  return { questions, canManage: access.isCreator, passPercent: QUIZ_PASS_PERCENT, result: results[0] && rows.length ? mapResult(results[0]) : null };
}

const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';

function readDraft(value: unknown): QuizDraftQuestion[] {
  const list = (value as { questions?: unknown })?.questions;
  if (!Array.isArray(list)) throw new ApiError(400, 'INVALID_QUIZ', 'Quiz invalide.');
  if (list.length > MAX_QUESTIONS) throw new ApiError(400, 'QUIZ_TOO_LONG', `Un quiz compte ${MAX_QUESTIONS} questions au plus.`);
  return list.map((item, index) => {
    const raw = item as { prompt?: unknown; options?: unknown; correctIndex?: unknown; explanation?: unknown };
    const label = `Question ${index + 1}`;
    const prompt = text(raw.prompt);
    if (prompt.length < 3 || prompt.length > 300) throw new ApiError(400, 'INVALID_QUIZ_PROMPT', `${label} : écris la question en 3 à 300 caractères.`);
    const options = Array.isArray(raw.options) ? raw.options.map(text) : [];
    if (options.length < 2 || options.length > 6) throw new ApiError(400, 'INVALID_QUIZ_OPTIONS', `${label} : propose de 2 à 6 réponses.`);
    if (options.some((option) => !option || option.length > 150)) throw new ApiError(400, 'INVALID_QUIZ_OPTIONS', `${label} : chaque réponse fait de 1 à 150 caractères.`);
    if (new Set(options.map((option) => option.toLowerCase())).size !== options.length) throw new ApiError(400, 'DUPLICATE_QUIZ_OPTIONS', `${label} : deux réponses sont identiques.`);
    const correctIndex = Number(raw.correctIndex);
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) throw new ApiError(400, 'INVALID_QUIZ_ANSWER', `${label} : choisis la bonne réponse.`);
    const explanation = text(raw.explanation);
    if (explanation.length > 500) throw new ApiError(400, 'INVALID_QUIZ_EXPLANATION', `${label} : l’explication fait 500 caractères au plus.`);
    return { prompt, options, correctIndex, explanation };
  });
}

/** Le créateur remplace tout le quiz. Les résultats des apprenants repartent de zéro, puisque les questions changent. */
export async function saveLessonQuiz(userId: string, lessonId: string, value: unknown): Promise<LessonQuiz> {
  const access = await lessonAccess(userId, lessonId);
  if (!access.isCreator) throw new ApiError(403, 'NOT_COURSE_OWNER', 'Seul le créateur peut modifier le quiz.');
  const questions = readDraft(value);
  const current = await loadQuestions(lessonId);
  const same = current.length === questions.length && current.every((row, index) => row.prompt === questions[index].prompt
    && Number(row.correct_index) === questions[index].correctIndex && row.explanation === questions[index].explanation
    && row.options.length === questions[index].options.length && row.options.every((option, position) => option === questions[index].options[position]));
  if (!same) {
    await database().query('DELETE FROM lesson_quiz_questions WHERE lesson_id = $1', [lessonId]);
    for (const [position, question] of questions.entries()) {
      await database().query('INSERT INTO lesson_quiz_questions (lesson_id, position, prompt, options, correct_index, explanation) VALUES ($1, $2, $3, $4, $5, $6)',
        [lessonId, position, question.prompt, question.options, question.correctIndex, question.explanation]);
    }
    await database().query('DELETE FROM lesson_quiz_results WHERE lesson_id = $1', [lessonId]);
  }
  return getLessonQuiz(userId, lessonId);
}

/**
 * Corrige un essai. À partir de 70 % de bonnes réponses, la leçon est cochée pour l’apprenant,
 * ce qui peut délivrer son certificat.
 */
export async function submitQuizAttempt(userId: string, lessonId: string, value: unknown): Promise<QuizAttempt> {
  const access = await lessonAccess(userId, lessonId);
  const rows = await loadQuestions(lessonId);
  if (!rows.length) throw new ApiError(404, 'QUIZ_NOT_FOUND', 'Cette leçon n’a pas de quiz.');
  const answers = (value as { answers?: unknown })?.answers;
  if (!Array.isArray(answers) || answers.length !== rows.length || answers.some((answer, index) => !Number.isInteger(answer) || answer < 0 || answer >= rows[index].options.length)) {
    throw new ApiError(400, 'INVALID_QUIZ_ANSWERS', 'Réponds à toutes les questions.');
  }
  const recent = await database().query("SELECT attempts, last_at > now() - interval '5 seconds' AS too_soon FROM lesson_quiz_results WHERE lesson_id = $1 AND user_id = $2", [lessonId, userId]) as { too_soon: boolean }[];
  if (recent[0]?.too_soon) throw new ApiError(429, 'QUIZ_TOO_FAST', 'Relis tes réponses avant de réessayer.');

  const corrections = rows.map((row, index) => ({ questionId: row.id, chosen: Number(answers[index]), correctIndex: Number(row.correct_index), correct: Number(answers[index]) === Number(row.correct_index), explanation: row.explanation }));
  const score = corrections.filter((item) => item.correct).length;
  const total = rows.length;
  const saved = await database().query(
    `INSERT INTO lesson_quiz_results (lesson_id, user_id, best_score, last_score, total) VALUES ($1, $2, $3, $3, $4)
     ON CONFLICT (lesson_id, user_id) DO UPDATE SET best_score = GREATEST(lesson_quiz_results.best_score, EXCLUDED.best_score),
       last_score = EXCLUDED.last_score, total = EXCLUDED.total, attempts = lesson_quiz_results.attempts + 1, last_at = now()
     RETURNING best_score, last_score, total, attempts, last_at`,
    [lessonId, userId, score, total],
  ) as ResultRow[];

  const passed = passes(score, total);
  let lessonCompleted = false;
  let certificate: QuizAttempt['certificate'] = null;
  if (passed && !access.isCreator) {
    try {
      certificate = (await setLessonCompleted(userId, lessonId, true)).certificate;
      lessonCompleted = true;
    } catch (error) {
      // Un accès offert sans inscription ne permet pas de cocher la leçon : la note reste enregistrée.
      if (!(error instanceof ApiError && error.status === 403)) throw error;
    }
  }
  return { score, total, passed, corrections, result: mapResult(saved[0]), lessonCompleted, certificate };
}
