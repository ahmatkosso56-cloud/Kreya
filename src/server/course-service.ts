import { database } from '@/server/database';
import { assertOwnedAsset } from '@/server/asset-service';
import { ApiError } from '@/server/http';
import { notRestricted } from '@/server/moderation';
import { createStreamUrl } from '@/server/storage-service';
import type { Course, CourseLesson, CourseModule } from '@/types/course';

type CourseRow = { id: string; title: string; description: string; price: string | number; currency: string; status: Course['status']; created_at: string | Date; updated_at: string | Date };
type ModuleRow = { id: string; course_id: string; title: string; position: number };
type LessonRow = { id: string; module_id: string; title: string; description: string; video_url: string | null; video_name: string; position: number };
type AccessibleLessonRow = LessonRow & { course_id: string; creator_id: string; enrolled_user_id: string | null; granted_user_id: string | null };

// Une vidéo privée n’est lisible qu’avec le lien signé de la leçon : les listes indiquent seulement sa présence.
const publicVideoUri = (value: string | null) => value && !value.startsWith('r2://') ? value : '';

function validateCourse(value: unknown) {
  if (!value || typeof value !== 'object') throw new ApiError(400, 'INVALID_BODY', 'Formation invalide.');
  const body = value as { title?: string; description?: string; price?: number };
  const title = body.title?.trim() ?? '';
  const description = body.description?.trim() ?? '';
  if (title.length < 3 || title.length > 160) throw new ApiError(400, 'INVALID_TITLE', 'Le titre doit contenir entre 3 et 160 caractères.');
  if (description.length < 10 || description.length > 10_000) throw new ApiError(400, 'INVALID_DESCRIPTION', 'La description doit contenir au moins 10 caractères.');
  if (!Number.isInteger(body.price) || Number(body.price) < 0 || Number(body.price) > 50_000_000) throw new ApiError(400, 'INVALID_PRICE', 'Prix invalide.');
  return { title, description, price: Number(body.price) };
}

async function hydrateCourses(rows: CourseRow[]): Promise<Course[]> {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const modules = await database().query('SELECT id, course_id, title, position FROM course_modules WHERE course_id = ANY($1::uuid[]) ORDER BY position', [ids]) as ModuleRow[];
  const moduleIds = modules.map((module) => module.id);
  const lessons = moduleIds.length
    ? await database().query('SELECT id, module_id, title, description, video_url, video_name, position FROM course_lessons WHERE module_id = ANY($1::uuid[]) ORDER BY position', [moduleIds]) as LessonRow[]
    : [];
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    price: Number(row.price),
    currency: row.currency,
    status: row.status,
    modules: modules.filter((module) => module.course_id === row.id).map((module): CourseModule => ({
      id: module.id,
      title: module.title,
      lessons: lessons.filter((lesson) => lesson.module_id === module.id).map((lesson): CourseLesson => ({
        id: lesson.id,
        title: lesson.title,
        description: lesson.description,
        videoUri: publicVideoUri(lesson.video_url),
        videoName: lesson.video_name,
        hasVideo: Boolean(lesson.video_url),
      })),
    })),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }));
}

const courseColumns = 'id, title, description, price, currency, status, created_at, updated_at';

/** `teaching` : formations créées. `learning` : formations suivies, même retirées de la vente. */
export async function listCourses(userId: string, scope: 'teaching' | 'learning') {
  const rows = scope === 'teaching'
    ? await database().query(`SELECT ${courseColumns} FROM courses WHERE creator_id = $1 AND status <> 'archived' ORDER BY created_at DESC`, [userId]) as CourseRow[]
    : await database().query(`SELECT c.${courseColumns.replaceAll(', ', ', c.')} FROM courses c JOIN course_enrollments e ON e.course_id = c.id WHERE e.user_id = $1 AND ${notRestricted('course', 'c.id')} ORDER BY e.enrolled_at DESC`, [userId]) as CourseRow[];
  return hydrateCourses(rows);
}

export async function createCourse(userId: string, role: string | undefined, value: unknown) {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  const input = validateCourse(value);
  const rows = await database()`INSERT INTO courses (creator_id, title, description, price) VALUES (${userId}, ${input.title}, ${input.description}, ${input.price}) RETURNING id, title, description, price, currency, status, created_at, updated_at` as CourseRow[];
  return (await hydrateCourses(rows))[0];
}

async function requireOwnedCourse(userId: string, courseId: string) {
  const rows = await database().query("SELECT id FROM courses WHERE id = $1 AND creator_id = $2 AND status <> 'archived' LIMIT 1", [courseId, userId]);
  if (!rows.length) throw new ApiError(404, 'COURSE_NOT_FOUND', 'Formation introuvable.');
}

export async function addCourseModule(userId: string, role: string | undefined, courseId: string, value: unknown) {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  await requireOwnedCourse(userId, courseId);
  const title = typeof (value as { title?: unknown })?.title === 'string' ? (value as { title: string }).title.trim() : '';
  if (title.length < 2 || title.length > 160) throw new ApiError(400, 'INVALID_TITLE', 'Titre de module invalide.');
  const rows = await database().query('INSERT INTO course_modules (course_id, title, position) SELECT $1, $2, COALESCE(MAX(position) + 1, 0) FROM course_modules WHERE course_id = $1 RETURNING id, title', [courseId, title]) as { id: string; title: string }[];
  return { ...rows[0], lessons: [] };
}

export async function addCourseLesson(userId: string, role: string | undefined, courseId: string, moduleId: string, value: unknown) {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  await requireOwnedCourse(userId, courseId);
  const moduleRows = await database().query('SELECT id FROM course_modules WHERE id = $1 AND course_id = $2 LIMIT 1', [moduleId, courseId]);
  if (!moduleRows.length) throw new ApiError(404, 'MODULE_NOT_FOUND', 'Module introuvable.');
  const body = value as Partial<Omit<CourseLesson, 'id'>>;
  const title = body.title?.trim() ?? '';
  const description = body.description?.trim() ?? '';
  if (title.length < 2 || title.length > 160) throw new ApiError(400, 'INVALID_TITLE', 'Titre de leçon invalide.');
  const videoUrl = typeof body.videoUri === 'string' && body.videoUri.trim() ? body.videoUri.trim() : null;
  if (videoUrl?.startsWith('r2://')) await assertOwnedAsset(userId, videoUrl, 'lesson_video');
  else if (videoUrl && (!/^https:\/\/[^\s]+$/i.test(videoUrl) || videoUrl.length > 1000)) throw new ApiError(400, 'INVALID_VIDEO', 'Envoie la vidéo dans le cloud ou utilise un lien https://.');
  const rows = await database().query('INSERT INTO course_lessons (module_id, title, description, video_url, video_name, position) SELECT $1, $2, $3, $4, $5, COALESCE(MAX(position) + 1, 0) FROM course_lessons WHERE module_id = $1 RETURNING id, title, description, video_url, video_name', [moduleId, title, description, videoUrl, body.videoName?.slice(0, 255) ?? '']) as Omit<LessonRow, 'module_id' | 'position'>[];
  const lesson = rows[0];
  return { id: lesson.id, title: lesson.title, description: lesson.description, videoUri: publicVideoUri(lesson.video_url), videoName: lesson.video_name, hasVideo: Boolean(lesson.video_url) };
}

export async function updateCourseDetails(userId: string, role: string | undefined, courseId: string, value: unknown) {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  const input = validateCourse(value);
  const rows = await database().query(`UPDATE courses SET title = $1, description = $2, price = $3, updated_at = now() WHERE id = $4 AND creator_id = $5 AND status <> 'archived' RETURNING ${courseColumns}`, [input.title, input.description, input.price, courseId, userId]) as CourseRow[];
  if (!rows[0]) throw new ApiError(404, 'COURSE_NOT_FOUND', 'Formation introuvable.');
  return (await hydrateCourses(rows))[0];
}

/** Supprime un module ou une leçon, sans jamais laisser une formation publiée vide. */
export async function removeCoursePart(userId: string, role: string | undefined, courseId: string, part: { moduleId: string; lessonId?: string }) {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  await requireOwnedCourse(userId, courseId);
  const remaining = await database().query(
    `SELECT c.status, COUNT(l.id) FILTER (WHERE ${part.lessonId ? 'l.id <> $2' : 'm.id <> $2'})::int AS lessons
     FROM courses c
     LEFT JOIN course_modules m ON m.course_id = c.id
     LEFT JOIN course_lessons l ON l.module_id = m.id
     WHERE c.id = $1
     GROUP BY c.id`,
    [courseId, part.lessonId ?? part.moduleId],
  ) as { status: string; lessons: number }[];
  if (remaining[0]?.status === 'published' && Number(remaining[0].lessons) === 0) throw new ApiError(409, 'LAST_LESSON', 'Dépublie la formation avant de retirer sa dernière leçon.');
  const rows = part.lessonId
    ? await database().query('DELETE FROM course_lessons l USING course_modules m WHERE l.id = $1 AND l.module_id = m.id AND m.id = $2 AND m.course_id = $3 RETURNING l.id', [part.lessonId, part.moduleId, courseId])
    : await database().query('DELETE FROM course_modules WHERE id = $1 AND course_id = $2 RETURNING id', [part.moduleId, courseId]);
  if (!rows.length) throw new ApiError(404, 'NOT_FOUND', part.lessonId ? 'Leçon introuvable.' : 'Module introuvable.');
}

export async function updateCourseStatus(userId: string, role: string | undefined, courseId: string, status: 'draft' | 'published') {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  if (status === 'published') {
    const lessons = await database().query('SELECT 1 FROM course_lessons l JOIN course_modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id WHERE c.id = $1 AND c.creator_id = $2 LIMIT 1', [courseId, userId]);
    if (!lessons.length) throw new ApiError(400, 'LESSON_REQUIRED', 'Ajoute au moins une leçon avant de publier.');
  }
  const rows = await database().query("UPDATE courses SET status = $1, updated_at = now() WHERE id = $2 AND creator_id = $3 AND status <> 'archived' RETURNING id", [status, courseId, userId]);
  if (!rows.length) throw new ApiError(404, 'COURSE_NOT_FOUND', 'Formation introuvable.');
}

export async function archiveCourse(userId: string, role: string | undefined, courseId: string) {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  const rows = await database().query("UPDATE courses SET status = 'archived', updated_at = now() WHERE id = $1 AND creator_id = $2 AND status <> 'archived' RETURNING id", [courseId, userId]);
  if (!rows.length) throw new ApiError(404, 'COURSE_NOT_FOUND', 'Formation introuvable.');
}

export async function getCompletedLessonIds(userId: string) {
  const rows = await database().query('SELECT lesson_id FROM course_progress WHERE user_id = $1 ORDER BY completed_at', [userId]) as { lesson_id: string }[];
  return rows.map((row) => row.lesson_id);
}

export async function setLessonCompleted(userId: string, lessonId: string, completed: boolean) {
  const accessible = await database().query("SELECT 1 FROM course_lessons l JOIN course_modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id LEFT JOIN course_enrollments e ON e.course_id = c.id AND e.user_id = $1 WHERE l.id = $2 AND (c.creator_id = $1 OR e.user_id IS NOT NULL) LIMIT 1", [userId, lessonId]);
  if (!accessible.length) throw new ApiError(403, 'COURSE_ACCESS_REQUIRED', 'Accès à cette leçon refusé.');
  if (completed) await database()`INSERT INTO course_progress (user_id, lesson_id) VALUES (${userId}, ${lessonId}) ON CONFLICT DO NOTHING`;
  else await database()`DELETE FROM course_progress WHERE user_id = ${userId} AND lesson_id = ${lessonId}`;
}

export async function getAccessibleLesson(userId: string, lessonId: string) {
  const rows = await database().query(
    `SELECT
       l.id, l.module_id, l.title, l.description, l.video_url, l.video_name, l.position,
       c.id AS course_id, c.creator_id,
       e.user_id AS enrolled_user_id,
       g.user_id AS granted_user_id
     FROM course_lessons l
     JOIN course_modules m ON m.id = l.module_id
     JOIN courses c ON c.id = m.course_id
     LEFT JOIN course_enrollments e ON e.course_id = c.id AND e.user_id = $1
     LEFT JOIN access_grants g ON g.content_type = 'course'
       AND g.content_id = c.id::text
       AND g.user_id = $1
       AND (g.expires_at IS NULL OR g.expires_at > now())
     WHERE l.id = $2 AND (c.creator_id = $1 OR ${notRestricted('course', 'c.id')})
     LIMIT 1`,
    [userId, lessonId],
  ) as AccessibleLessonRow[];
  const lesson = rows[0];
  if (!lesson) throw new ApiError(404, 'LESSON_NOT_FOUND', 'Leçon introuvable.');

  // Une formation retirée de la vente reste ouverte à ceux qui y ont déjà accès.
  if (![lesson.creator_id, lesson.enrolled_user_id, lesson.granted_user_id].includes(userId)) throw new ApiError(403, 'COURSE_ACCESS_REQUIRED', 'Inscription requise pour ouvrir cette leçon.');
  const videoUri = lesson.video_url?.startsWith('r2://') ? await createStreamUrl(lesson.video_url.slice(5)) : lesson.video_url ?? '';

  return {
    courseId: lesson.course_id,
    lesson: {
      id: lesson.id,
      title: lesson.title,
      description: lesson.description,
      videoUri,
      videoName: lesson.video_name,
      hasVideo: Boolean(lesson.video_url),
    },
  };
}
