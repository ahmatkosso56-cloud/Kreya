import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import { lessonAccess } from '@/server/lesson-qa-service';
import type { CourseNotes, LessonNote } from '@/types/lesson-note';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Assez pour une vraie prise de notes, pas assez pour en faire un espace de stockage. */
const MAX_NOTES_PER_LESSON = 200;

type NoteRow = { id: string; lesson_id: string; content: string; position_seconds: number | null; created_at: string; updated_at: string };

const mapNote = (row: NoteRow): LessonNote => ({
  id: String(row.id),
  lessonId: String(row.lesson_id),
  content: String(row.content),
  positionSeconds: row.position_seconds === null ? null : Number(row.position_seconds),
  createdAt: new Date(row.created_at).toISOString(),
  updatedAt: new Date(row.updated_at).toISOString(),
});

const readContent = (body: unknown) => {
  const value = (body as { content?: unknown } | null)?.content;
  const content = typeof value === 'string' ? value.trim() : '';
  if (!content || content.length > 2000) throw new ApiError(400, 'INVALID_NOTE', 'Écris ta note (2000 caractères au plus).');
  return content;
};

const readPosition = (body: unknown) => {
  const value = (body as { positionSeconds?: unknown } | null)?.positionSeconds;
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 86400) throw new ApiError(400, 'INVALID_POSITION', 'Moment de la vidéo invalide.');
  return Math.floor(value);
};

const COLUMNS = 'id, lesson_id, content, position_seconds, created_at, updated_at';

/** Mes notes d’une leçon, dans l’ordre de la vidéo puis de leur création. */
export async function listLessonNotes(userId: string, lessonId: string): Promise<LessonNote[]> {
  await lessonAccess(userId, lessonId);
  const rows = await database().query(
    `SELECT ${COLUMNS} FROM lesson_notes WHERE user_id = $1 AND lesson_id = $2 ORDER BY position_seconds ASC NULLS LAST, created_at ASC`,
    [userId, lessonId],
  ) as NoteRow[];
  return rows.map(mapNote);
}

export async function addLessonNote(userId: string, lessonId: string, body: unknown): Promise<LessonNote> {
  await lessonAccess(userId, lessonId);
  const content = readContent(body);
  const positionSeconds = readPosition(body);
  const [count] = await database()`SELECT COUNT(*) AS count FROM lesson_notes WHERE user_id = ${userId} AND lesson_id = ${lessonId}` as { count: string }[];
  if (Number(count?.count ?? 0) >= MAX_NOTES_PER_LESSON) throw new ApiError(429, 'TOO_MANY_NOTES', `Tu as atteint ${MAX_NOTES_PER_LESSON} notes sur cette leçon.`);
  const rows = await database().query(
    `INSERT INTO lesson_notes (user_id, lesson_id, content, position_seconds) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
    [userId, lessonId, content, positionSeconds],
  ) as NoteRow[];
  return mapNote(rows[0]);
}

/** Seul l’auteur modifie ou supprime une note : pour les autres, elle n’existe pas. */
export async function updateLessonNote(userId: string, noteId: string, body: unknown): Promise<LessonNote> {
  if (!UUID.test(noteId)) throw new ApiError(404, 'NOTE_NOT_FOUND', 'Note introuvable.');
  const content = readContent(body);
  const rows = await database().query(
    `UPDATE lesson_notes SET content = $3, updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING ${COLUMNS}`,
    [noteId, userId, content],
  ) as NoteRow[];
  if (!rows[0]) throw new ApiError(404, 'NOTE_NOT_FOUND', 'Note introuvable.');
  return mapNote(rows[0]);
}

export async function deleteLessonNote(userId: string, noteId: string) {
  if (!UUID.test(noteId)) throw new ApiError(404, 'NOTE_NOT_FOUND', 'Note introuvable.');
  const rows = await database()`DELETE FROM lesson_notes WHERE id = ${noteId} AND user_id = ${userId} RETURNING id` as { id: string }[];
  if (!rows[0]) throw new ApiError(404, 'NOTE_NOT_FOUND', 'Note introuvable.');
}

/** Toutes mes notes d’une formation, rangées dans l’ordre du programme. */
export async function listCourseNotes(userId: string, courseId: string): Promise<CourseNotes> {
  if (!UUID.test(courseId)) throw new ApiError(404, 'COURSE_NOT_FOUND', 'Formation introuvable.');
  const courseRows = await database().query(
    `SELECT c.id, c.title,
       (c.creator_id = $1
         OR EXISTS (SELECT 1 FROM course_enrollments e WHERE e.course_id = c.id AND e.user_id = $1)
         OR EXISTS (SELECT 1 FROM access_grants g WHERE g.content_type = 'course' AND g.content_id = c.id::text AND g.user_id = $1 AND (g.expires_at IS NULL OR g.expires_at > now()))) AS has_access
     FROM courses c WHERE c.id = $2 LIMIT 1`,
    [userId, courseId],
  ) as { id: string; title: string; has_access: boolean }[];
  const course = courseRows[0];
  if (!course) throw new ApiError(404, 'COURSE_NOT_FOUND', 'Formation introuvable.');
  if (!course.has_access) throw new ApiError(403, 'COURSE_ACCESS_REQUIRED', 'Inscris-toi à la formation pour prendre des notes.');
  const rows = await database().query(
    `SELECT n.id, n.lesson_id, n.content, n.position_seconds, n.created_at, n.updated_at, l.title AS lesson_title, m.title AS module_title
     FROM lesson_notes n
     JOIN course_lessons l ON l.id = n.lesson_id
     JOIN course_modules m ON m.id = l.module_id
     WHERE n.user_id = $1 AND m.course_id = $2
     ORDER BY m.position, l.position, n.position_seconds ASC NULLS LAST, n.created_at ASC`,
    [userId, courseId],
  ) as (NoteRow & { lesson_title: string; module_title: string })[];
  const lessons: CourseNotes['lessons'] = [];
  for (const row of rows) {
    let group = lessons[lessons.length - 1];
    if (!group || group.lessonId !== String(row.lesson_id)) {
      group = { lessonId: String(row.lesson_id), lessonTitle: String(row.lesson_title), moduleTitle: String(row.module_title), notes: [] };
      lessons.push(group);
    }
    group.notes.push(mapNote(row));
  }
  return { courseId: String(course.id), courseTitle: String(course.title), total: rows.length, lessons };
}
