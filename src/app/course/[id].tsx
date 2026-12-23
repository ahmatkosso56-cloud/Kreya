import { Link, router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { ReviewSection } from '@/components/review-section';
import { LoadingView, StateMessage } from '@/components/state-message';
import { useCourseProgress } from '@/hooks/use-course-progress';
import { useCourses } from '@/hooks/use-courses';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { CourseCertificate } from '@/types/course';
import { courseApi } from '@/utils/course-api';

export default function CourseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { courses, isLoading, error, reload } = useCourses('learning');
  const { completedLessonIds } = useCourseProgress();
  const course = courses.find((item) => item.id === id);
  const { user } = useSession();
  const [certificates, setCertificates] = useState<CourseCertificate[]>([]);
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  useRemoteLoad(courseApi.enabled && user ? `certificates.${user.id}.${completedLessonIds.length}` : null, () => courseApi.listCertificates(), setCertificates);
  const certificate = certificates.find((item) => item.courseId === id);

  if (!course && isLoading) return <LoadingView />;
  if (!course) return <StateMessage icon="▶" title="Formation introuvable" message={error ?? 'Elle n’est pas dans tes formations.'} actionLabel="Réessayer" onAction={reload} />;
  const lessons = course.modules.flatMap((module) => module.lessons);
  const completed = lessons.filter((lesson) => completedLessonIds.includes(lesson.id)).length;
  const progress = lessons.length ? Math.round((completed / lessons.length) * 100) : 0;
  const nextLesson = lessons.find((lesson) => !completedLessonIds.includes(lesson.id));

  async function claim() {
    setIsClaiming(true); setClaimError(null);
    try {
      const issued = await courseApi.claimCertificate(course!.id);
      setCertificates((current) => [issued, ...current]);
    } catch (caught) { setClaimError(caught instanceof Error ? caught.message : 'Certificat indisponible.'); }
    finally { setIsClaiming(false); }
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 42 }}>
      <View style={{ padding: 22, borderRadius: 26, backgroundColor: palette.green, gap: 12 }}>
        <Text selectable style={{ color: palette.mint, fontSize: 12, fontWeight: '900' }}>FORMATION</Text>
        <Text selectable style={{ color: palette.white, fontSize: 27, lineHeight: 33, fontWeight: '900' }}>{course.title}</Text>
        <Text selectable style={{ color: '#D8E9E1', lineHeight: 21 }}>{course.description}</Text>
        <View style={{ height: 8, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
          <View style={{ width: `${progress}%`, height: '100%', borderRadius: 99, backgroundColor: palette.yellow }} />
        </View>
        <Text selectable style={{ color: palette.white, fontSize: 12, fontWeight: '800' }}>{completed}/{lessons.length} leçons terminées</Text>
        {nextLesson ? (
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/lesson-player', params: { courseId: course.id, lessonId: nextLesson.id } } as unknown as Href)} style={{ alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 99, backgroundColor: palette.yellow }}>
            <Text style={{ color: palette.green, fontWeight: '900' }}>{completed ? 'Reprendre' : 'Commencer'} : {nextLesson.title} ›</Text>
          </Pressable>
        ) : null}
      </View>
      <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/course-notes/[id]', params: { id: course.id } } as unknown as Href)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: '#FFF8E6', borderWidth: 1, borderColor: palette.line }}>
        <Text style={{ fontSize: 22 }}>📝</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: palette.ink, fontWeight: '900' }}>Mes notes</Text>
          <Text style={{ color: palette.muted, fontSize: 12 }}>Tout ce que tu as noté pendant les leçons</Text>
        </View>
        <Text style={{ color: palette.muted }}>›</Text>
      </Pressable>
      {certificate ? (
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/certificate/[id]', params: { id: certificate.id } } as unknown as Href)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 22, backgroundColor: palette.yellow }}>
          <Text style={{ fontSize: 28 }}>🎓</Text>
          <View style={{ flex: 1, gap: 3 }}>
            <Text selectable style={{ color: palette.green, fontSize: 12, fontWeight: '900' }}>CERTIFICAT OBTENU</Text>
            <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>Voir et partager mon certificat</Text>
          </View>
          <Text style={{ color: palette.green, fontSize: 20 }}>›</Text>
        </Pressable>
      ) : progress === 100 && courseApi.enabled ? (
        <View style={{ padding: 18, gap: 10, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
          <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>Toutes les leçons sont terminées 🎉</Text>
          <PrimaryButton label={isClaiming ? 'Création…' : 'Obtenir mon certificat'} onPress={() => void claim()} disabled={isClaiming} />
          {claimError ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{claimError}</Text> : null}
        </View>
      ) : (
        <Text selectable style={{ color: palette.muted, textAlign: 'center' }}>🎓 Termine toutes les leçons pour obtenir ton certificat.</Text>
      )}
      {course.modules.map((module, moduleIndex) => (
        <View key={module.id} style={{ borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, overflow: 'hidden' }}>
          <View style={{ padding: 16, backgroundColor: palette.sand, gap: 3 }}>
            <Text selectable style={{ color: palette.coral, fontSize: 11, fontWeight: '900' }}>MODULE {moduleIndex + 1}</Text>
            <Text selectable style={{ color: palette.ink, fontSize: 17, fontWeight: '900' }}>{module.title}</Text>
          </View>
          {module.lessons.map((lesson, lessonIndex) => {
            const done = completedLessonIds.includes(lesson.id);
            return (
              <Link key={lesson.id} href={{ pathname: '/lesson-player', params: { courseId: course.id, lessonId: lesson.id } } as unknown as Href} asChild>
                <Pressable style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 15, borderTopWidth: 1, borderTopColor: palette.line }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: done ? palette.greenSoft : palette.blueSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: done ? palette.green : palette.blue, fontWeight: '900' }}>{done ? '✓' : '▶'}</Text>
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>{lessonIndex + 1}. {lesson.title}</Text>
                    <Text selectable numberOfLines={1} style={{ color: palette.muted, fontSize: 12 }}>{lesson.quizCount ? `Quiz · ${lesson.quizCount} question${lesson.quizCount > 1 ? 's' : ''}${lesson.description ? ` · ${lesson.description}` : ''}` : lesson.description || 'Leçon vidéo'}</Text>
                  </View>
                  <Text style={{ color: palette.muted }}>›</Text>
                </Pressable>
              </Link>
            );
          })}
        </View>
      ))}
      <ReviewSection type="course" itemId={course.id} />
    </ScrollView>
  );
}
