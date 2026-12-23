import { useCallback, useEffect } from 'react';

import { useStoredState } from '@/hooks/use-stored-state';
import { useSession } from '@/providers/session-provider';
import type { CourseCertificate } from '@/types/course';
import { courseApi } from '@/utils/course-api';

const EMPTY_PROGRESS: string[] = [];

export function useCourseProgress() {
  const { user } = useSession();
  const [completedLessonIds, setCompletedLessonIds] = useStoredState(
    `kreya.course-progress.${user?.id ?? 'guest'}`,
    EMPTY_PROGRESS,
  );

  useEffect(() => {
    if (!courseApi.enabled || !user) return;
    let active = true;
    void courseApi.getProgress().then((ids) => { if (active) setCompletedLessonIds(ids); }).catch(() => undefined);
    return () => { active = false; };
  }, [setCompletedLessonIds, user]);

  /** Coche ou décoche la leçon. Renvoie le certificat quand cette leçon termine la formation. */
  const toggleLesson = useCallback(
    async (lessonId: string): Promise<CourseCertificate | null> => {
      const completed = !completedLessonIds.includes(lessonId);
      const nextIds = completed ? [...completedLessonIds, lessonId] : completedLessonIds.filter((id) => id !== lessonId);
      setCompletedLessonIds(nextIds);
      if (!courseApi.enabled || !user) return null;
      try {
        return (await courseApi.setProgress(lessonId, completed)).certificate ?? null;
      } catch {
        setCompletedLessonIds(completedLessonIds);
        return null;
      }
    },
    [completedLessonIds, setCompletedLessonIds, user],
  );

  return { completedLessonIds, toggleLesson };
}
