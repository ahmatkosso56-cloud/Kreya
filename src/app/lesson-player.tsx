import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { ProgressBar } from '@/components/learning-cards';
import { LessonNotesPanel } from '@/components/lesson-notes';
import { LessonHeader, LessonMessage, LessonVideo, type LessonVideoController } from '@/components/lesson-parts';
import { LessonQuestionsPanel } from '@/components/lesson-questions';
import { LessonQuizCard } from '@/components/lesson-quiz';
import { PrimaryButton } from '@/components/primary-button';
import { layout, palette } from '@/constants/kreya-theme';
import { useCourseProgress } from '@/hooks/use-course-progress';
import { useCourses } from '@/hooks/use-courses';
import { useSession } from '@/providers/session-provider';
import type { CourseCertificate, CourseLesson } from '@/types/course';
import { courseApi } from '@/utils/course-api';
import { courseProgress } from '@/utils/learning';

export default function LessonPlayerScreen() {
  const { courseId, lessonId, at } = useLocalSearchParams<{ courseId: string; lessonId: string; at?: string }>();
  const startAt = Number(at);
  return <LessonPlayer key={`${lessonId}.${at ?? ''}`} courseId={courseId} lessonId={lessonId} startAt={Number.isFinite(startAt) ? startAt : undefined} />;
}

function LessonPlayer({ courseId, lessonId, startAt }: { courseId: string; lessonId: string; startAt?: number }) {
  const { user } = useSession();
  const videoRef = useRef<LessonVideoController | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const { courses } = useCourses('learning');
  const { completedLessonIds, toggleLesson, markCompleted } = useCourseProgress();
  const [verifiedLesson, setVerifiedLesson] = useState<CourseLesson | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(courseApi.enabled);
  const [certificate, setCertificate] = useState<CourseCertificate | null>(null);
  const course = courses.find((item) => item.id === courseId);
  const courseLessons = course?.modules.flatMap((module) => module.lessons) ?? [];
  const lessonIndex = courseLessons.findIndex((item) => item.id === lessonId);
  const cachedLesson = courseLessons[lessonIndex];
  const nextLesson = lessonIndex >= 0 ? courseLessons[lessonIndex + 1] : undefined;
  const previousLesson = lessonIndex > 0 ? courseLessons[lessonIndex - 1] : undefined;
  const moduleTitle = course?.modules.find((module) => module.lessons.some((item) => item.id === lessonId))?.title;
  const progress = course ? courseProgress(course, completedLessonIds) : null;
  const goTo = (target: CourseLesson) => router.replace({ pathname: '/lesson-player', params: { courseId, lessonId: target.id } } as unknown as Href);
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
      ref={scrollRef}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: layout.pagePadding, gap: 20, paddingBottom: 42, width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center' }}>
      {course && progress ? (
        <Pressable accessibilityRole="link" accessibilityLabel={`Programme de ${course.title}`} onPress={() => router.push({ pathname: '/course/[id]', params: { id: course.id } } as unknown as Href)} style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text numberOfLines={1} style={{ flex: 1, color: palette.green, fontSize: 13, fontWeight: '900' }}>{course.title}</Text>
            <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>Leçon {lessonIndex + 1} sur {courseLessons.length}</Text>
          </View>
          <ProgressBar percent={progress.percent} color={palette.green} />
          {moduleTitle ? <Text numberOfLines={1} style={{ color: palette.muted, fontSize: 12 }}>{moduleTitle} · {progress.percent} % de la formation</Text> : null}
        </Pressable>
      ) : null}
      <LessonVideo lesson={lesson} controllerRef={videoRef} startAt={startAt} onEnd={() => { if (!completedLessonIds.includes(lesson.id)) void toggle(); }} />
      <LessonHeader lesson={lesson} />
      <Pressable
        accessibilityRole="button"
        onPress={() => void toggle()}
        style={{ minHeight: 54, borderRadius: 18, backgroundColor: isCompleted ? palette.greenSoft : palette.coral, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: isCompleted ? palette.green : palette.white, fontWeight: '900' }}>
          {isCompleted ? '✓ Leçon terminée' : 'Marquer comme terminée'}
        </Text>
      </Pressable>
      <LessonQuizCard
        courseId={courseId}
        lessonId={lesson.id}
        lessonTitle={lesson.title}
        userId={user?.id}
        onLessonCompleted={(issued) => { markCompleted(lesson.id); if (issued) setCertificate(issued); }}
      />
      {certificate ? (
        <View accessibilityLiveRegion="polite" style={{ padding: 20, gap: 12, borderRadius: 24, backgroundColor: palette.green }}>
          <Text selectable style={{ color: palette.yellow, fontSize: 12, fontWeight: '900' }}>FORMATION TERMINÉE</Text>
          <Text selectable style={{ color: palette.white, fontSize: 20, lineHeight: 26, fontWeight: '900' }}>Bravo ! Ton certificat est prêt.</Text>
          <PrimaryButton label="Voir mon certificat" onPress={() => router.push({ pathname: '/certificate/[id]', params: { id: certificate.id } } as unknown as Href)} />
        </View>
      ) : null}
      {nextLesson || previousLesson ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {previousLesson ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Leçon précédente : ${previousLesson.title}`} onPress={() => goTo(previousLesson)} style={{ flex: 1, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, gap: 4 }}>
              <Text style={{ color: palette.muted, fontSize: 11, fontWeight: '900' }}>‹ PRÉCÉDENTE</Text>
              <Text numberOfLines={2} style={{ color: palette.ink, fontWeight: '800' }}>{previousLesson.title}</Text>
            </Pressable>
          ) : null}
          {nextLesson ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Leçon suivante : ${nextLesson.title}`} onPress={() => goTo(nextLesson)} style={{ flex: 1, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: isCompleted ? palette.green : palette.line, backgroundColor: isCompleted ? palette.greenSoft : palette.white, gap: 4, alignItems: 'flex-end' }}>
              <Text style={{ color: palette.green, fontSize: 11, fontWeight: '900' }}>SUIVANTE ›</Text>
              <Text numberOfLines={2} style={{ color: palette.ink, fontWeight: '800', textAlign: 'right' }}>{nextLesson.title}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {!nextLesson && isCompleted && !certificate && progress && progress.done < progress.total ? (
        <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 20 }}>C’était la dernière leçon du programme. Il te reste {progress.total - progress.done} leçon{progress.total - progress.done > 1 ? 's' : ''} à terminer pour obtenir ton certificat.</Text>
      ) : null}
      <LessonNotesPanel
        courseId={courseId}
        lessonId={lesson.id}
        userId={user?.id}
        hasVideo={Boolean(lesson.videoUri)}
        currentTime={() => videoRef.current?.currentTime() ?? null}
        onSeek={(seconds) => { videoRef.current?.seekTo(seconds); scrollRef.current?.scrollTo({ y: 0, animated: true }); }}
      />
      <LessonQuestionsPanel lessonId={lesson.id} userId={user?.id} userName={user?.name} />
    </ScrollView>
  );
}
