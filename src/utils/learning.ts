import type { Course, CourseLesson } from '@/types/course';

export type CourseProgress = {
  course: Course;
  total: number;
  done: number;
  percent: number;
  /** Première leçon pas encore terminée, dans l’ordre du programme. */
  nextLesson: CourseLesson | null;
  /** Position de la dernière leçon terminée dans l’historique (plus grand = plus récent), -1 si rien. */
  lastActivity: number;
};

export function courseProgress(course: Course, completedLessonIds: string[]): CourseProgress {
  const lessons = course.modules.flatMap((module) => module.lessons);
  const done = lessons.filter((lesson) => completedLessonIds.includes(lesson.id)).length;
  const lessonIds = new Set(lessons.map((lesson) => lesson.id));
  let lastActivity = -1;
  completedLessonIds.forEach((id, index) => { if (lessonIds.has(id)) lastActivity = index; });
  return {
    course,
    total: lessons.length,
    done,
    percent: lessons.length ? Math.round((done / lessons.length) * 100) : 0,
    nextLesson: lessons.find((lesson) => !completedLessonIds.includes(lesson.id)) ?? null,
    lastActivity,
  };
}

/** Formations rangées comme sur Udemy : en cours (la plus récente d’abord), pas commencées, terminées. */
export function sortLearning(courses: Course[], completedLessonIds: string[]) {
  const all = courses.map((course) => courseProgress(course, completedLessonIds));
  const finished = all.filter((item) => item.total > 0 && item.done === item.total);
  const inProgress = all.filter((item) => item.done > 0 && item.done < item.total).sort((a, b) => b.lastActivity - a.lastActivity);
  const notStarted = all.filter((item) => item.done === 0 && item.total > 0);
  const empty = all.filter((item) => item.total === 0);
  return { inProgress, notStarted, finished, empty, resume: inProgress[0] ?? notStarted[0] ?? null };
}

const DAY = 86_400_000;
const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

/**
 * Semaine d’apprentissage (du lundi au dimanche, à l’heure du téléphone) et série de jours d’affilée
 * avec au moins une leçon terminée. La série continue si la dernière leçon date d’hier.
 */
export function learningWeek(activity: string[], now: number) {
  const days = new Set(activity.map((iso) => dayKey(new Date(iso))));
  const today = new Date(now);
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index);
    return { label: date.toLocaleDateString('fr-FR', { weekday: 'narrow' }).toLocaleUpperCase('fr'), active: days.has(dayKey(date)), isToday: dayKey(date) === dayKey(today), isFuture: date.getTime() > today.getTime() };
  });
  const weekStart = monday.getTime();
  const lessonsThisWeek = activity.filter((iso) => new Date(iso).getTime() >= weekStart).length;
  let streak = 0;
  // Aujourd’hui sans leçon ne casse pas encore la série : on part d’hier.
  let cursor = days.has(dayKey(today)) ? today : new Date(today.getTime() - DAY);
  while (days.has(dayKey(cursor))) {
    streak += 1;
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
  }
  return { week, lessonsThisWeek, streak, learnedToday: days.has(dayKey(today)) };
}
