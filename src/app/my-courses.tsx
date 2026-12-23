import { Link, router, type Href } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { ContinueLearningCard, LearningCourseRow, LearningWeekCard } from '@/components/learning-cards';
import { LoadingView, StateMessage } from '@/components/state-message';
import { layout, palette } from '@/constants/kreya-theme';
import { useCourseProgress } from '@/hooks/use-course-progress';
import { useCourses } from '@/hooks/use-courses';
import { useNowOnce } from '@/hooks/use-now';
import { learningWeek, sortLearning, type CourseProgress } from '@/utils/learning';

/** Mes formations, comme sur Udemy : reprendre là où on s’est arrêté, semaine d’apprentissage, puis tout le reste. */
export default function MyCoursesScreen() {
  const { courses, isLoading, error, reload } = useCourses('learning');
  const { completedLessonIds, activity } = useCourseProgress();
  const now = useNowOnce();
  const { inProgress, notStarted, finished, empty, resume } = sortLearning(courses, completedLessonIds);
  const week = learningWeek(activity, now);
  const others = [...inProgress, ...notStarted].filter((item) => item.course.id !== resume?.course.id);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: layout.pagePadding, paddingBottom: 42, alignItems: 'center' }}
      refreshControl={<RefreshControl refreshing={isLoading && courses.length > 0} onRefresh={reload} />}
    >
      <View style={{ width: '100%', maxWidth: layout.maxWidth, gap: 18 }}>
        <View style={{ gap: 6 }}>
          <Text selectable style={{ color: palette.ink, fontSize: 29, fontWeight: '900' }}>Mes formations</Text>
          <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Avance à ton rythme. Ta progression est sauvegardée automatiquement.</Text>
        </View>

        {resume ? <ContinueLearningCard item={resume} /> : null}
        {courses.length ? <LearningWeekCard data={week} /> : null}

        <Section title={resume ? 'Tes autres formations' : 'À commencer'} items={others} />
        <Section title="Terminées" items={finished} footer={finished.length ? (
          <Link href={'/certificates' as Href} asChild>
            <Pressable accessibilityRole="link" style={{ alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99, backgroundColor: palette.greenSoft }}>
              <Text style={{ color: palette.green, fontSize: 13, fontWeight: '900' }}>🏅 Voir mes certificats</Text>
            </Pressable>
          </Link>
        ) : null} />
        <Section title="Bientôt disponibles" items={empty} />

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
      </View>
    </ScrollView>
  );
}

function Section({ title, items, footer }: { title: string; items: CourseProgress[]; footer?: React.ReactNode }) {
  if (!items.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <Text selectable accessibilityRole="header" style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>{title} · {items.length}</Text>
      {items.map((item) => <LearningCourseRow key={item.course.id} item={item} />)}
      {footer}
    </View>
  );
}
