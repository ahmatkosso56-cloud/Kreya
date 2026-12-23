import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { LessonHeader, LessonMessage, LessonVideo } from '@/components/lesson-parts';
import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { useCourseProgress } from '@/hooks/use-course-progress';
import { useCourses } from '@/hooks/use-courses';
import type { CourseCertificate, CourseLesson } from '@/types/course';
import { courseApi } from '@/utils/course-api';

export default function LessonPlayerScreen() {
  const { courseId, lessonId } = useLocalSearchParams<{ courseId: string; lessonId: string }>();
  return <LessonPlayer key={lessonId} courseId={courseId} lessonId={lessonId} />;
}

function LessonPlayer({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const { courses } = useCourses('learning');
  const { completedLessonIds, toggleLesson } = useCourseProgress();
  const [verifiedLesson, setVerifiedLesson] = useState<CourseLesson | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(courseApi.enabled);
  const [certificate, setCertificate] = useState<CourseCertificate | null>(null);
  const course = courses.find((item) => item.id === courseId);
  const courseLessons = course?.modules.flatMap((module) => module.lessons) ?? [];
  const lessonIndex = courseLessons.findIndex((item) => item.id === lessonId);
  const cachedLesson = courseLessons[lessonIndex];
  const nextLesson = lessonIndex >= 0 ? courseLessons[lessonIndex + 1] : undefined;
  const lesson = courseApi.enabled ? verifiedLesson : cachedLesson;
  const isCompleted = completedLessonIds.includes(lessonId);

  useEffect(() => {
    if (!courseApi.enabled || !lessonId) return;
    let active = true;
    void courseApi.getLesson(lessonId)
      .then(({ courseId: verifiedCourseId, lesson: serverLesson }) => {
        if (!active) return;
        if (courseId && verifiedCourseId !== courseId) {
          setAccessError('Cette leçon ne fait pas partie de cette formation.');
          setVerifiedLesson(null);
          return;
        }
        setVerifiedLesson(serverLesson);
      })
      .catch((caught) => {
        if (!active) return;
        setVerifiedLesson(null);
        setAccessError(caught instanceof Error ? caught.message : 'Accès à la leçon refusé.');
      })
      .finally(() => { if (active) setIsVerifying(false); });
    return () => { active = false; };
  }, [courseId, lessonId]);

  async function toggle() {
    if (!lesson) return;
    const issued = await toggleLesson(lesson.id);
    if (issued) setCertificate(issued);
  }

  if (isVerifying) return <LessonMessage text="Vérification de ton accès…" />;
  if (accessError) return <LessonMessage text={accessError} isError />;
  if (!lesson) return <LessonMessage text="Leçon introuvable." />;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 42 }}>
      <LessonVideo lesson={lesson} onEnd={() => { if (!completedLessonIds.includes(lesson.id)) void toggle(); }} />
      <LessonHeader lesson={lesson} />
      <Pressable
        accessibilityRole="button"
        onPress={() => void toggle()}
        style={{ minHeight: 54, borderRadius: 18, backgroundColor: isCompleted ? palette.greenSoft : palette.coral, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: isCompleted ? palette.green : palette.white, fontWeight: '900' }}>
          {isCompleted ? '✓ Leçon terminée' : 'Marquer comme terminée'}
        </Text>
      </Pressable>
      {certificate ? (
        <View accessibilityLiveRegion="polite" style={{ padding: 20, gap: 12, borderRadius: 24, backgroundColor: palette.green }}>
          <Text selectable style={{ color: palette.yellow, fontSize: 12, fontWeight: '900' }}>FORMATION TERMINÉE</Text>
          <Text selectable style={{ color: palette.white, fontSize: 20, lineHeight: 26, fontWeight: '900' }}>Bravo ! Ton certificat est prêt.</Text>
          <PrimaryButton label="Voir mon certificat" onPress={() => router.push({ pathname: '/certificate/[id]', params: { id: certificate.id } } as unknown as Href)} />
        </View>
      ) : null}
      {nextLesson ? (
        <Pressable accessibilityRole="button" onPress={() => router.replace({ pathname: '/lesson-player', params: { courseId, lessonId: nextLesson.id } } as unknown as Href)} style={{ padding: 16, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, gap: 4 }}>
          <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>LEÇON SUIVANTE</Text>
          <Text style={{ color: palette.green, fontWeight: '900' }}>{nextLesson.title} ›</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
