import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { notRestricted } from '@/server/moderation';
import { notifyUser } from '@/server/notification-service';
import type { CreatorQuestion, LessonAnswer, LessonQuestion, LessonQuestions } from '@/types/course';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Au plus 10 questions par heure et par personne, pour éviter les abus. */
const QUESTIONS_PER_HOUR = 10;

type LessonAccess = { lessonId: string; lessonTitle: string; courseId: string; courseTitle: string; creatorId: string; isCreator: boolean };
type QuestionRow = { id: string; lesson_id: string; author_id: string; author_name: string; content: string; created_at: string | Date; resolved_at: string | Date | null };
type AnswerRow = { id: string; question_id: string; author_id: string; author_name: string; content: string; created_at: string | Date };

/** Mêmes règles que pour ouvrir la leçon : le créateur, les inscrits et les accès offerts. */
export async function lessonAccess(userId: string, lessonId: string): Promise<LessonAccess> {
  if (!UUID.test(lessonId)) throw new ApiError(404, 'LESSON_NOT_FOUND', 'Leçon introuvable.');
  const rows = await database().query(
    `SELECT l.id, l.title AS lesson_title, c.id AS course_id, c.title AS course_title, c.creator_id,
       (c.creator_id = $1
         OR EXISTS (SELECT 1 FROM course_enrollments e WHERE e.course_id = c.id AND e.user_id = $1)
         OR EXISTS (SELECT 1 FROM access_grants g WHERE g.content_type = 'course' AND g.content_id = c.id::text AND g.user_id = $1 AND (g.expires_at IS NULL OR g.expires_at > now()))) AS has_access
     FROM course_lessons l JOIN course_modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id
     WHERE l.id = $2 LIMIT 1`,
    [userId, lessonId],
  ) as { id: string; lesson_title: string; course_id: string; course_title: string; creator_id: string; has_access: boolean }[];
  const row = rows[0];
  if (!row) throw new ApiError(404, 'LESSON_NOT_FOUND', 'Leçon introuvable.');
  if (!row.has_access) throw new ApiError(403, 'COURSE_ACCESS_REQUIRED', 'Inscris-toi à la formation pour voir et poser des questions.');
  return { lessonId: row.id, lessonTitle: row.lesson_title, courseId: row.course_id, courseTitle: row.course_title, creatorId: row.creator_id, isCreator: row.creator_id === userId };
}

const readContent = (value: unknown, min: number) => {
  const content = typeof (value as { content?: unknown })?.content === 'string' ? (value as { content: string }).content.trim() : '';
  if (content.length < min || content.length > 2000) throw new ApiError(400, 'INVALID_CONTENT', min > 1 ? 'Écris ta question en au moins 3 caractères (2000 au plus).' : 'Réponse invalide (2000 caractères au plus).');
  return content;
};

const lessonRoute = (access: Pick<LessonAccess, 'courseId' | 'lessonId'>) => `/lesson-player?courseId=${access.courseId}&lessonId=${access.lessonId}`;

async function hydrate(rows: QuestionRow[], creatorId: (row: QuestionRow) => string): Promise<LessonQuestion[]> {
  const ids = rows.map((row) => row.id);
  const answers = ids.length
    ? await database().query(`SELECT a.id, a.question_id, a.author_id, u.name AS author_name, a.content, a.created_at FROM lesson_answers a JOIN users u ON u.id = a.author_id WHERE a.question_id = ANY($1::uuid[]) AND ${notRestricted('lesson_answer', 'a.id')} ORDER BY a.created_at`, [ids]) as AnswerRow[]
    : [];
  return rows.map((row) => ({
    id: row.id,
    lessonId: row.lesson_id,
    authorId: row.author_id,
    authorName: row.author_name,
    content: row.content,
    createdAt: new Date(row.created_at).toISOString(),
    resolved: Boolean(row.resolved_at),
    answers: answers.filter((answer) => answer.question_id === row.id).map((answer): LessonAnswer => ({
      id: answer.id,
      authorId: answer.author_id,
      authorName: answer.author_name,
      byCreator: answer.author_id === creatorId(row),
      content: answer.content,
      createdAt: new Date(answer.created_at).toISOString(),
    })),
  }));
}

const questionColumns = 'q.id, q.lesson_id, q.author_id, u.name AS author_name, q.content, q.created_at, q.resolved_at';

/** Questions d’une leçon : les sans réponse d’abord, puis les plus récentes. */
export async function listLessonQuestions(userId: string, lessonId: string): Promise<LessonQuestions> {
  const access = await lessonAccess(userId, lessonId);
  const rows = await database().query(
    `SELECT ${questionColumns} FROM lesson_questions q JOIN users u ON u.id = q.author_id
     WHERE q.lesson_id = $1 AND ${notRestricted('lesson_question', 'q.id')} AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = $2 AND b.blocked_id = q.author_id)
     ORDER BY (q.resolved_at IS NULL) DESC, q.created_at DESC LIMIT 100`,
    [lessonId, userId],
  ) as QuestionRow[];
  return { questions: await hydrate(rows, () => access.creatorId), canManage: access.isCreator };
}

export async function askLessonQuestion(userId: string, lessonId: string, value: unknown) {
  const access = await lessonAccess(userId, lessonId);
  const content = readContent(value, 3);
  const recent = await database().query("SELECT COUNT(*)::int AS count FROM lesson_questions WHERE author_id = $1 AND created_at > now() - interval '1 hour'", [userId]) as { count: number }[];
  if (recent[0].count >= QUESTIONS_PER_HOUR) throw new ApiError(429, 'TOO_MANY_QUESTIONS', 'Tu as posé beaucoup de questions cette heure-ci. Réessaie un peu plus tard.');
  const rows = await database().query(
    `WITH inserted AS (INSERT INTO lesson_questions (lesson_id, author_id, content) VALUES ($1, $2, $3) RETURNING *)
     SELECT ${questionColumns} FROM inserted q JOIN users u ON u.id = q.author_id`,
    [lessonId, userId, content],
  ) as QuestionRow[];
  if (!access.isCreator) {
    await notifyUser(access.creatorId, { title: `Nouvelle question sur « ${access.lessonTitle} »`, body: `${rows[0].author_name} : ${content.slice(0, 120)}`, category: 'course', route: '/creator-questions' });
  }
  return (await hydrate(rows, () => access.creatorId))[0];
}

async function questionIn(lessonId: string, questionId: string) {
  if (!UUID.test(questionId)) throw new ApiError(404, 'QUESTION_NOT_FOUND', 'Question introuvable.');
  const rows = await database().query('SELECT id, author_id, content FROM lesson_questions WHERE id = $1 AND lesson_id = $2', [questionId, lessonId]) as { id: string; author_id: string; content: string }[];
  if (!rows[0]) throw new ApiError(404, 'QUESTION_NOT_FOUND', 'Question introuvable.');
  return rows[0];
}

export async function answerLessonQuestion(userId: string, lessonId: string, questionId: string, value: unknown) {
  const access = await lessonAccess(userId, lessonId);
  const question = await questionIn(lessonId, questionId);
  const content = readContent(value, 1);
  const rows = await database().query(
    `WITH inserted AS (INSERT INTO lesson_answers (question_id, author_id, content) VALUES ($1, $2, $3) RETURNING *)
     SELECT a.id, a.question_id, a.author_id, u.name AS author_name, a.content, a.created_at FROM inserted a JOIN users u ON u.id = a.author_id`,
    [questionId, userId, content],
  ) as AnswerRow[];
  const answer = rows[0];
  if (question.author_id !== userId) {
    const who = access.isCreator ? `${answer.author_name} (créateur)` : answer.author_name;
    await notifyUser(question.author_id, { title: `${who} a répondu à ta question`, body: content.slice(0, 140), category: 'course', route: lessonRoute(access) });
  }
  return { id: answer.id, authorId: answer.author_id, authorName: answer.author_name, byCreator: access.isCreator, content: answer.content, createdAt: new Date(answer.created_at).toISOString() } satisfies LessonAnswer;
}

/** L’auteur de la question ou le créateur la marque comme résolue (ou la rouvre). */
export async function setQuestionResolved(userId: string, lessonId: string, questionId: string, resolved: boolean) {
  const access = await lessonAccess(userId, lessonId);
  const question = await questionIn(lessonId, questionId);
  if (question.author_id !== userId && !access.isCreator) throw new ApiError(403, 'NOT_ALLOWED', 'Seul l’auteur de la question ou le créateur peut la marquer comme résolue.');
  await database().query('UPDATE lesson_questions SET resolved_at = CASE WHEN $2 THEN COALESCE(resolved_at, now()) ELSE NULL END WHERE id = $1', [questionId, resolved]);
  return { resolved };
}

/** L’auteur supprime sa question ; le créateur peut supprimer n’importe laquelle de sa formation. */
export async function deleteLessonQuestion(userId: string, lessonId: string, questionId: string) {
  const access = await lessonAccess(userId, lessonId);
  const question = await questionIn(lessonId, questionId);
  if (question.author_id !== userId && !access.isCreator) throw new ApiError(403, 'NOT_ALLOWED', 'Tu ne peux supprimer que tes propres questions.');
  await database().query('DELETE FROM lesson_questions WHERE id = $1', [questionId]);
}

export async function deleteLessonAnswer(userId: string, lessonId: string, questionId: string, answerId: string) {
  const access = await lessonAccess(userId, lessonId);
  await questionIn(lessonId, questionId);
  if (!UUID.test(answerId)) throw new ApiError(404, 'ANSWER_NOT_FOUND', 'Réponse introuvable.');
  const rows = await database().query('SELECT author_id FROM lesson_answers WHERE id = $1 AND question_id = $2', [answerId, questionId]) as { author_id: string }[];
  if (!rows[0]) throw new ApiError(404, 'ANSWER_NOT_FOUND', 'Réponse introuvable.');
  if (rows[0].author_id !== userId && !access.isCreator) throw new ApiError(403, 'NOT_ALLOWED', 'Tu ne peux supprimer que tes propres réponses.');
  await database().query('DELETE FROM lesson_answers WHERE id = $1', [answerId]);
}

/**
 * Boîte du créateur : questions de ses formations encore ouvertes et sans réponse de sa part,
 * les plus anciennes d’abord pour ne laisser personne attendre.
 */
export async function listCreatorQuestions(userId: string, role: string | undefined): Promise<CreatorQuestion[]> {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  const rows = await database().query(
    `SELECT ${questionColumns}, c.id AS course_id, c.title AS course_title, l.title AS lesson_title
     FROM lesson_questions q
     JOIN users u ON u.id = q.author_id
     JOIN course_lessons l ON l.id = q.lesson_id
     JOIN course_modules m ON m.id = l.module_id
     JOIN courses c ON c.id = m.course_id
     WHERE c.creator_id = $1 AND q.author_id <> $1 AND q.resolved_at IS NULL AND ${notRestricted('lesson_question', 'q.id')}
       AND NOT EXISTS (SELECT 1 FROM lesson_answers a WHERE a.question_id = q.id AND a.author_id = $1)
     ORDER BY q.created_at LIMIT 100`,
    [userId],
  ) as (QuestionRow & { course_id: string; course_title: string; lesson_title: string })[];
  const questions = await hydrate(rows, () => userId);
  return questions.map((question, index) => ({ ...question, courseId: rows[index].course_id, courseTitle: rows[index].course_title, lessonTitle: rows[index].lesson_title }));
}
