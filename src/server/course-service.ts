import { database } from '@/server/database';
import { assertOwnedAsset } from '@/server/asset-service';
import { ApiError } from '@/server/http';
import { notRestricted } from '@/server/moderation';
import { createStreamUrl } from '@/server/storage-service';
import type { Course, CourseCertificate, CourseLesson, CourseModule, CourseOutline } from '@/types/course';

type CourseRow = { id: string; title: string; description: string; price: string | number; currency: string; status: Course['status']; learning_outcomes: unknown; requirements: unknown; created_at: string | Date; updated_at: string | Date };
type ModuleRow = { id: string; course_id: string; title: string; position: number };
type LessonRow = { id: string; module_id: string; title: string; description: string; video_url: string | null; video_name: string; position: number; is_preview: boolean; quiz_count?: number };
type AccessibleLessonRow = LessonRow & { course_id: string; creator_id: string; enrolled_user_id: string | null; granted_user_id: string | null };

// Une vidéo privée n’est lisible qu’avec le lien signé de la leçon : les listes indiquent seulement sa présence.
const publicVideoUri = (value: string | null) => value && !value.startsWith('r2://') ? value : '';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_LIST_ITEMS = 8;

/** Liste facultative de points courts (objectifs, prérequis). `undefined` : champ absent, on garde l’existant. */
function validatePointList(value: unknown, label: string) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) throw new ApiError(400, 'INVALID_LIST', `${label} : liste invalide.`);
  const items = (value as string[]).map((item) => item.trim()).filter(Boolean);
  if (items.length > MAX_LIST_ITEMS) throw new ApiError(400, 'INVALID_LIST', `${label} : ${MAX_LIST_ITEMS} points au maximum.`);
  if (items.some((item) => item.length < 3 || item.length > 160)) throw new ApiError(400, 'INVALID_LIST', `${label} : chaque point fait entre 3 et 160 caractères.`);
  return items;
}

const pointList = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

function validateCourse(value: unknown) {
  if (!value || typeof value !== 'object') throw new ApiError(400, 'INVALID_BODY', 'Formation invalide.');
  const body = value as { title?: string; description?: string; price?: number; learningOutcomes?: unknown; requirements?: unknown };
  const title = body.title?.trim() ?? '';
  const description = body.description?.trim() ?? '';
  if (title.length < 3 || title.length > 160) throw new ApiError(400, 'INVALID_TITLE', 'Le titre doit contenir entre 3 et 160 caractères.');
  if (description.length < 10 || description.length > 10_000) throw new ApiError(400, 'INVALID_DESCRIPTION', 'La description doit contenir au moins 10 caractères.');
  if (!Number.isInteger(body.price) || Number(body.price) < 0 || Number(body.price) > 50_000_000) throw new ApiError(400, 'INVALID_PRICE', 'Prix invalide.');
  return {
    title, description, price: Number(body.price),
    learningOutcomes: validatePointList(body.learningOutcomes, 'Ce que tu vas apprendre'),
    requirements: validatePointList(body.requirements, 'Prérequis'),
  };
}

async function hydrateCourses(rows: CourseRow[]): Promise<Course[]> {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const modules = await database().query('SELECT id, course_id, title, position FROM course_modules WHERE course_id = ANY($1::uuid[]) ORDER BY position', [ids]) as ModuleRow[];
  const moduleIds = modules.map((module) => module.id);
  const lessons = moduleIds.length
    ? await database().query('SELECT l.id, l.module_id, l.title, l.description, l.video_url, l.video_name, l.position, l.is_preview, (SELECT COUNT(*)::int FROM lesson_quiz_questions q WHERE q.lesson_id = l.id) AS quiz_count FROM course_lessons l WHERE l.module_id = ANY($1::uuid[]) ORDER BY l.position', [moduleIds]) as LessonRow[]
    : [];
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    price: Number(row.price),
    currency: row.currency,
    status: row.status,
    learningOutcomes: pointList(row.learning_outcomes),
    requirements: pointList(row.requirements),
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
        isPreview: Boolean(lesson.is_preview),
        quizCount: Number(lesson.quiz_count ?? 0),
      })),
    })),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }));
}

const courseColumns = 'id, title, description, price, currency, status, learning_outcomes, requirements, created_at, updated_at';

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
  const rows = await database().query(`INSERT INTO courses (creator_id, title, description, price, learning_outcomes, requirements) VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb) RETURNING ${courseColumns}`, [userId, input.title, input.description, input.price, JSON.stringify(input.learningOutcomes ?? []), JSON.stringify(input.requirements ?? [])]) as CourseRow[];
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
  const rows = await database().query(
    `UPDATE courses SET title = $1, description = $2, price = $3,
       learning_outcomes = COALESCE($6::jsonb, learning_outcomes), requirements = COALESCE($7::jsonb, requirements), updated_at = now()
     WHERE id = $4 AND creator_id = $5 AND status <> 'archived' RETURNING ${courseColumns}`,
    [input.title, input.description, input.price, courseId, userId,
      input.learningOutcomes ? JSON.stringify(input.learningOutcomes) : null, input.requirements ? JSON.stringify(input.requirements) : null],
  ) as CourseRow[];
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

/** Dates des leçons terminées ces 60 derniers jours, pour la série et la semaine d’apprentissage. */
export async function getRecentLearningActivity(userId: string) {
  const rows = await database().query("SELECT completed_at FROM course_progress WHERE user_id = $1 AND completed_at > now() - interval '60 days' ORDER BY completed_at DESC LIMIT 500", [userId]) as { completed_at: string | Date }[];
  return rows.map((row) => new Date(row.completed_at).toISOString());
}

export async function setLessonCompleted(userId: string, lessonId: string, completed: boolean) {
  const accessible = await database().query("SELECT c.id AS course_id FROM course_lessons l JOIN course_modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id LEFT JOIN course_enrollments e ON e.course_id = c.id AND e.user_id = $1 WHERE l.id = $2 AND (c.creator_id = $1 OR e.user_id IS NOT NULL) LIMIT 1", [userId, lessonId]) as { course_id: string }[];
  if (!accessible.length) throw new ApiError(403, 'COURSE_ACCESS_REQUIRED', 'Accès à cette leçon refusé.');
  if (!completed) {
    await database()`DELETE FROM course_progress WHERE user_id = ${userId} AND lesson_id = ${lessonId}`;
    return { certificate: null };
  }
  await database()`INSERT INTO course_progress (user_id, lesson_id) VALUES (${userId}, ${lessonId}) ON CONFLICT DO NOTHING`;
  return { certificate: await issueCertificateIfComplete(userId, accessible[0].course_id) };
}

type CertificateRow = { id: string; course_id: string; learner_name: string; course_title: string; creator_name: string; lesson_count: number; issued_at: string | Date };
const certificateColumns = 'id, course_id, learner_name, course_title, creator_name, lesson_count, issued_at';
const mapCertificate = (row: CertificateRow): CourseCertificate => ({
  id: row.id, courseId: row.course_id, learnerName: row.learner_name, courseTitle: row.course_title,
  creatorName: row.creator_name, lessonCount: Number(row.lesson_count), issuedAt: new Date(row.issued_at).toISOString(),
});

/**
 * Délivre le certificat quand l’apprenant a terminé toutes les leçons d’une formation qu’il suit.
 * Le créateur de la formation n’en reçoit pas. Un certificat déjà obtenu est renvoyé tel quel.
 */
async function issueCertificateIfComplete(userId: string, courseId: string) {
  const inserted = await database().query(
    `INSERT INTO course_certificates (user_id, course_id, learner_name, course_title, creator_name, lesson_count)
     SELECT u.id, c.id, u.name, c.title, creator.name, totals.total
     FROM courses c
     JOIN users u ON u.id = $1
     JOIN users creator ON creator.id = c.creator_id
     CROSS JOIN LATERAL (
       SELECT COUNT(*)::int AS total, COUNT(p.lesson_id)::int AS done
       FROM course_lessons l
       JOIN course_modules m ON m.id = l.module_id
       LEFT JOIN course_progress p ON p.lesson_id = l.id AND p.user_id = $1
       WHERE m.course_id = c.id
     ) totals
     WHERE c.id = $2 AND c.creator_id <> $1 AND totals.total > 0 AND totals.done = totals.total
       AND (
         EXISTS (SELECT 1 FROM course_enrollments e WHERE e.user_id = $1 AND e.course_id = c.id)
         OR EXISTS (SELECT 1 FROM access_grants g WHERE g.user_id = $1 AND g.content_type = 'course' AND g.content_id = c.id::text AND (g.expires_at IS NULL OR g.expires_at > now()))
       )
     ON CONFLICT (user_id, course_id) DO NOTHING
     RETURNING ${certificateColumns}`,
    [userId, courseId],
  ) as CertificateRow[];
  if (inserted[0]) return mapCertificate(inserted[0]);
  const existing = await database().query(`SELECT ${certificateColumns} FROM course_certificates WHERE user_id = $1 AND course_id = $2 LIMIT 1`, [userId, courseId]) as CertificateRow[];
  return existing[0] ? mapCertificate(existing[0]) : null;
}

/** Pour une formation terminée avant l’arrivée des certificats : le délivre si toutes les leçons sont faites. */
export async function claimCertificate(userId: string, courseId: string) {
  if (!UUID_PATTERN.test(courseId)) throw new ApiError(404, 'COURSE_NOT_FOUND', 'Formation introuvable.');
  const certificate = await issueCertificateIfComplete(userId, courseId);
  if (!certificate) throw new ApiError(409, 'COURSE_NOT_COMPLETED', 'Termine toutes les leçons de la formation pour obtenir ton certificat.');
  return certificate;
}

export async function listMyCertificates(userId: string) {
  const rows = await database().query(`SELECT ${certificateColumns} FROM course_certificates WHERE user_id = $1 ORDER BY issued_at DESC`, [userId]) as CertificateRow[];
  return rows.map(mapCertificate);
}

/** Page publique de vérification : n’expose que ce qui est imprimé sur le certificat. */
export async function getPublicCertificate(certificateId: string) {
  if (!UUID_PATTERN.test(certificateId)) throw new ApiError(404, 'CERTIFICATE_NOT_FOUND', 'Certificat introuvable.');
  const rows = await database().query(`SELECT ${certificateColumns} FROM course_certificates WHERE id = $1 LIMIT 1`, [certificateId]) as CertificateRow[];
  if (!rows[0]) throw new ApiError(404, 'CERTIFICATE_NOT_FOUND', 'Certificat introuvable.');
  return mapCertificate(rows[0]);
}

/** Active ou retire l’aperçu gratuit d’une leçon. */
export async function setLessonPreview(userId: string, role: string | undefined, courseId: string, moduleId: string, lessonId: string, isPreview: boolean) {
  if (role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  await requireOwnedCourse(userId, courseId);
  const rows = await database().query('UPDATE course_lessons l SET is_preview = $1 FROM course_modules m WHERE l.id = $2 AND l.module_id = m.id AND m.id = $3 AND m.course_id = $4 RETURNING l.id', [isPreview, lessonId, moduleId, courseId]);
  if (!rows.length) throw new ApiError(404, 'LESSON_NOT_FOUND', 'Leçon introuvable.');
}

const publicCourseCondition = `c.status = 'published' AND EXISTS (SELECT 1 FROM users creator WHERE creator.id = c.creator_id AND creator.status = 'active') AND ${notRestricted('course', 'c.id')}`;

/** Programme visible avant l’achat : titres des modules et des leçons, sans les vidéos. */
export async function getCourseOutline(courseId: string): Promise<CourseOutline> {
  if (!UUID_PATTERN.test(courseId)) throw new ApiError(404, 'COURSE_NOT_FOUND', 'Formation introuvable.');
  const rows = await database().query(`SELECT c.${courseColumns.replaceAll(', ', ', c.')} FROM courses c WHERE c.id = $1 AND ${publicCourseCondition} LIMIT 1`, [courseId]) as CourseRow[];
  const course = (await hydrateCourses(rows))[0];
  if (!course) throw new ApiError(404, 'COURSE_NOT_FOUND', 'Formation introuvable.');
  return {
    learningOutcomes: course.learningOutcomes ?? [],
    requirements: course.requirements ?? [],
    modules: course.modules.map((module) => ({
      id: module.id,
      title: module.title,
      lessons: module.lessons.map((lesson) => ({ id: lesson.id, title: lesson.title, isPreview: Boolean(lesson.isPreview), hasVideo: Boolean(lesson.hasVideo), quizCount: lesson.quizCount ?? 0 })),
    })),
  };
}

/** Leçon en aperçu gratuit : lisible sans compte, seulement si la formation est en vente. */
export async function getPreviewLesson(lessonId: string) {
  if (!UUID_PATTERN.test(lessonId)) throw new ApiError(404, 'LESSON_NOT_FOUND', 'Leçon introuvable.');
  const rows = await database().query(
    `SELECT l.id, l.title, l.description, l.video_url, l.video_name, c.id AS course_id
     FROM course_lessons l JOIN course_modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id
     WHERE l.id = $1 AND l.is_preview AND ${publicCourseCondition} LIMIT 1`,
    [lessonId],
  ) as { id: string; title: string; description: string; video_url: string | null; video_name: string; course_id: string }[];
  const lesson = rows[0];
  if (!lesson) throw new ApiError(404, 'LESSON_NOT_FOUND', 'Cette leçon n’est pas en aperçu gratuit.');
  const videoUri = lesson.video_url?.startsWith('r2://') ? await createStreamUrl(lesson.video_url.slice(5)) : lesson.video_url ?? '';
  return {
    courseId: lesson.course_id,
    lesson: { id: lesson.id, title: lesson.title, description: lesson.description, videoUri, videoName: lesson.video_name, hasVideo: Boolean(lesson.video_url), isPreview: true },
  };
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
