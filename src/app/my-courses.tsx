import { Link, router, type Href } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { formatPrice } from '@/data/mock-products';
import { useCourseProgress } from '@/hooks/use-course-progress';
import { useCourses } from '@/hooks/use-courses';

export default function MyCoursesScreen() {
  const { courses, isLoading, error, reload } = useCourses('learning');
  const { completedLessonIds } = useCourseProgress();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 42 }}>
      <View style={{ gap: 6 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 29, fontWeight: '900' }}>Mes formations</Text>
        <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Avance à ton rythme. Ta progression est sauvegardée automatiquement.</Text>
      </View>
      {courses.map((course) => {
        const lessons = course.modules.flatMap((module) => module.lessons);
        const completed = lessons.filter((lesson) => completedLessonIds.includes(lesson.id)).length;
        const progress = lessons.length ? Math.round((completed / lessons.length) * 100) : 0;
        return (
          <Link key={course.id} href={{ pathname: '/course/[id]', params: { id: course.id } } as unknown as Href} asChild>
            <Pressable style={{ padding: 18, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 13 }}>
              <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: palette.blueSoft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: palette.blue, fontSize: 22 }}>▶</Text></View>
              <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>{course.title}</Text>
              <Text selectable style={{ color: palette.muted, fontSize: 13 }}>{lessons.length} leçon{lessons.length === 1 ? '' : 's'} · {formatPrice(course.price, course.currency)}</Text>
              <View style={{ height: 8, borderRadius: 99, backgroundColor: palette.sand, overflow: 'hidden' }}>
                <View style={{ width: `${progress}%`, height: '100%', borderRadius: 99, backgroundColor: palette.coral }} />
              </View>
              <Text selectable style={{ color: palette.green, fontSize: 12, fontWeight: '900' }}>{progress}% terminé</Text>
            </Pressable>
          </Link>
        );
      })}
      {!courses.length && isLoading ? <LoadingView /> : null}
      {!courses.length && !isLoading ? (
        <StateMessage
          icon="▶"
          title={error ? 'Chargement impossible' : 'Aucune formation pour l’instant'}
          message={error ?? 'Les formations que tu achètes ou rejoins gratuitement apparaissent ici.'}
          actionLabel={error ? 'Réessayer' : 'Explorer les formations'}
          onAction={error ? reload : () => router.push({ pathname: '/marketplace', params: { type: 'course' } } as Href)}
        />
      ) : null}
    </ScrollView>
  );
}
