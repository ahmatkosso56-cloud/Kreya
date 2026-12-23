import { Link, useLocalSearchParams, type Href } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import { ReviewSection } from '@/components/review-section';
import { LoadingView, StateMessage } from '@/components/state-message';
import { useCourseProgress } from '@/hooks/use-course-progress';
import { useCourses } from '@/hooks/use-courses';

export default function CourseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { courses, isLoading, error, reload } = useCourses('learning');
  const { completedLessonIds } = useCourseProgress();
  const course = courses.find((item) => item.id === id);

  if (!course && isLoading) return <LoadingView />;
  if (!course) return <StateMessage icon="▶" title="Formation introuvable" message={error ?? 'Elle n’est pas dans tes formations.'} actionLabel="Réessayer" onAction={reload} />;
  const lessons = course.modules.flatMap((module) => module.lessons);
  const completed = lessons.filter((lesson) => completedLessonIds.includes(lesson.id)).length;
  const progress = lessons.length ? Math.round((completed / lessons.length) * 100) : 0;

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
      </View>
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
                    <Text selectable numberOfLines={1} style={{ color: palette.muted, fontSize: 12 }}>{lesson.description || 'Leçon vidéo'}</Text>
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
