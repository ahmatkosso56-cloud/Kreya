import { useEvent, useEventListener } from 'expo';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import { useCourseProgress } from '@/hooks/use-course-progress';
import { useCourses } from '@/hooks/use-courses';
import type { CourseLesson } from '@/types/course';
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
  const course = courses.find((item) => item.id === courseId);
  const courseLessons = course?.modules.flatMap((module) => module.lessons) ?? [];
  const lessonIndex = courseLessons.findIndex((item) => item.id === lessonId);
  const cachedLesson = courseLessons[lessonIndex];
  const nextLesson = lessonIndex >= 0 ? courseLessons[lessonIndex + 1] : undefined;
  const lesson = courseApi.enabled ? verifiedLesson : cachedLesson;
  const player = useVideoPlayer(lesson?.videoUri || null, (videoPlayer) => {
    videoPlayer.loop = false;
    videoPlayer.timeUpdateEventInterval = 1;
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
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

  useEventListener(player, 'playToEnd', () => {
    if (lesson && !completedLessonIds.includes(lesson.id)) toggleLesson(lesson.id);
  });

  if (isVerifying) return <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 24 }}><Text selectable>Vérification de ton accès…</Text></ScrollView>;
  if (accessError) return <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 24 }}><Text selectable accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{accessError}</Text></ScrollView>;
  if (!lesson) return <ScrollView contentInsetAdjustmentBehavior="automatic"><Text selectable>Leçon introuvable.</Text></ScrollView>;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 42 }}>
      {lesson.videoUri ? <View style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: '#000' }}>
        <VideoView
          player={player}
          nativeControls
          allowsPictureInPicture
          fullscreenOptions={{ enable: true }}
          contentFit="contain"
          style={{ width: '100%', aspectRatio: 16 / 9 }}
        />
      </View> : null}
      <View style={{ gap: 8 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 26, lineHeight: 32, fontWeight: '900' }}>{lesson.title}</Text>
        <Text selectable style={{ color: palette.muted, fontSize: 15, lineHeight: 23 }}>{lesson.description || 'Prends des notes et avance à ton rythme.'}</Text>
      </View>
      {lesson.videoUri ? <Pressable
        onPress={() => (isPlaying ? player.pause() : player.play())}
        style={{ minHeight: 52, borderRadius: 17, backgroundColor: palette.blueSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: palette.blue, fontWeight: '900' }}>{isPlaying ? 'Mettre en pause' : 'Lire la vidéo'}</Text>
      </Pressable> : null}
      <Pressable
        onPress={() => toggleLesson(lesson.id)}
        style={{ minHeight: 54, borderRadius: 18, backgroundColor: isCompleted ? palette.greenSoft : palette.coral, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: isCompleted ? palette.green : palette.white, fontWeight: '900' }}>
          {isCompleted ? '✓ Leçon terminée' : 'Marquer comme terminée'}
        </Text>
      </Pressable>
      {nextLesson ? (
        <Pressable accessibilityRole="button" onPress={() => router.replace({ pathname: '/lesson-player', params: { courseId, lessonId: nextLesson.id } } as unknown as Href)} style={{ padding: 16, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, gap: 4 }}>
          <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>LEÇON SUIVANTE</Text>
          <Text style={{ color: palette.green, fontWeight: '900' }}>{nextLesson.title} ›</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
