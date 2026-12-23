import { useCallback, useEffect } from 'react';

import { useStoredState } from '@/hooks/use-stored-state';
import { useSession } from '@/providers/session-provider';
import type { CourseCertificate } from '@/types/course';
import { courseApi } from '@/utils/course-api';

const EMPTY_PROGRESS: string[] = [];
const EMPTY_ACTIVITY: string[] = [];

export function useCourseProgress() {
  const { user } = useSession();
  const [completedLessonIds, setCompletedLessonIds] = useStoredState(
    `kreya.course-progress.${user?.id ?? 'guest'}`,
    EMPTY_PROGRESS,
  );
  // Dates des leçons terminées récemment (série de jours, semaine d’apprentissage).
  const [activity, setActivity] = useStoredState(`kreya.learning-activity.${user?.id ?? 'guest'}`, EMPTY_ACTIVITY);

  useEffect(() => {
    if (!courseApi.enabled || !user) return;
    let active = true;
    void courseApi.getProgress().then((result) => {
      if (!active) return;
      setCompletedLessonIds(result.completedLessonIds);
      if (result.activity) setActivity(result.activity);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [setActivity, setCompletedLessonIds, user]);

  /** Coche ou décoche la leçon. Renvoie le certificat quand cette leçon termine la formation. */
  const toggleLesson = useCallback(
    async (lessonId: string): Promise<CourseCertificate | null> => {
      const completed = !completedLessonIds.includes(lessonId);
      const nextIds = completed ? [...completedLessonIds, lessonId] : completedLessonIds.filter((id) => id !== lessonId);
      setCompletedLessonIds(nextIds);
      if (completed) setActivity((dates) => [new Date().toISOString(), ...dates]);
      if (!courseApi.enabled || !user) return null;
      try {
        return (await courseApi.setProgress(lessonId, completed)).certificate ?? null;
      } catch {
        setCompletedLessonIds(completedLessonIds);
        return null;
      }
    },
    [completedLessonIds, setActivity, setCompletedLessonIds, user],
  );

  /** Coche la leçon sur l’appareil quand le serveur l’a déjà cochée (quiz réussi). */
  const markCompleted = useCallback((lessonId: string) => {
    if (completedLessonIds.includes(lessonId)) return;
    setCompletedLessonIds([...completedLessonIds, lessonId]);
    setActivity((dates) => [new Date().toISOString(), ...dates]);
  }, [completedLessonIds, setActivity, setCompletedLessonIds]);

  return { completedLessonIds, activity, toggleLesson, markCompleted };
}
