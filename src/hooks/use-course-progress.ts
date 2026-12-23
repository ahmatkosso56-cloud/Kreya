import { useCallback, useEffect } from 'react';

import { useStoredState } from '@/hooks/use-stored-state';
import { useSession } from '@/providers/session-provider';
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

  const toggleLesson = useCallback(
    (lessonId: string) => {
      const completed = !completedLessonIds.includes(lessonId);
      const nextIds = completed ? [...completedLessonIds, lessonId] : completedLessonIds.filter((id) => id !== lessonId);
      setCompletedLessonIds(nextIds);
      if (courseApi.enabled && user) {
        void courseApi.setProgress(lessonId, completed).catch(() => setCompletedLessonIds(completedLessonIds));
      }
    },
    [completedLessonIds, setCompletedLessonIds, user],
  );

  return { completedLessonIds, toggleLesson };
}
