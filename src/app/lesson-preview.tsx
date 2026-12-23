import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { LessonHeader, LessonMessage, LessonVideo } from '@/components/lesson-parts';
import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import type { CourseLesson } from '@/types/course';
import { courseApi } from '@/utils/course-api';

export default function LessonPreviewScreen() {
  const { courseId, lessonId } = useLocalSearchParams<{ courseId: string; lessonId: string }>();
  return <PreviewLesson key={lessonId} courseId={courseId} lessonId={lessonId} />;
}

/** Leçon en aperçu gratuit : ouverte à tous, sans progression. */
function PreviewLesson({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const [lesson, setLesson] = useState<CourseLesson | null>(null);
  const [error, setError] = useState<string | null>(courseApi.enabled ? null : 'L’aperçu demande une connexion au serveur.');

  useEffect(() => {
    if (!courseApi.enabled || !lessonId) return;
    let active = true;
    void courseApi.getPreviewLesson(lessonId)
      .then((result) => {
        if (!active) return;
        if (courseId && result.courseId !== courseId) setError('Cette leçon ne fait pas partie de cette formation.');
        else setLesson(result.lesson);
      })
      .catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Aperçu indisponible.'); });
    return () => { active = false; };
  }, [courseId, lessonId]);

  if (error) return <LessonMessage text={error} isError />;
  if (!lesson) return <LessonMessage text="Chargement de l’aperçu…" />;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 42 }}>
      <LessonVideo lesson={lesson} />
      <LessonHeader lesson={lesson} badge="APERÇU GRATUIT" />
      <View style={{ padding: 18, gap: 12, borderRadius: 22, backgroundColor: palette.greenSoft }}>
        <Text selectable style={{ color: palette.green, fontWeight: '900', fontSize: 16 }}>Ça te plaît ?</Text>
        <Text selectable style={{ color: palette.ink, lineHeight: 21 }}>Rejoins la formation pour accéder à toutes les leçons, suivre ta progression et obtenir ton certificat.</Text>
        <PrimaryButton label="Voir la formation" onPress={() => router.replace({ pathname: '/course-preview/[id]', params: { id: courseId } } as Href)} />
      </View>
    </ScrollView>
  );
}

