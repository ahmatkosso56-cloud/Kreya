import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { formatPrice } from '@/data/mock-products';
import { useCourses } from '@/hooks/use-courses';
import { Course } from '@/types/course';
import { confirmAction } from '@/utils/confirm';

export default function CreatorCoursesScreen() {
  const { courses, isLoading, error: loadError, reload, togglePublished, removeCourse } = useCourses('teaching');
  const [error, setError] = useState<string | null>(null);

  async function publish(course: Course) {
    const lessonCount = course.modules.reduce((total, module) => total + module.lessons.length, 0);
    if (course.status === 'draft' && lessonCount === 0) {
      setError('Ajoute au moins une leçon vidéo avant de publier.');
      return;
    }
    setError(null);
    try { await togglePublished(course.id); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Action impossible.'); }
  }

  async function remove(course: Course) {
    setError(null);
    try { await removeCourse(course.id); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Suppression impossible.'); }
  }

  function confirmRemove(course: Course) {
    confirmAction({ title: `Supprimer « ${course.title} » ?`, message: 'Elle ne sera plus en vente. Les apprenants déjà inscrits gardent leur accès.', confirmLabel: 'Supprimer', onConfirm: () => void remove(course) });
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 42 }}>
      <Link href={'/create-course' as Href} asChild>
        <Pressable style={{ minHeight: 54, borderRadius: 18, backgroundColor: palette.coral, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: palette.white, fontWeight: '900' }}>＋ Créer une formation</Text>
        </Pressable>
      </Link>
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}

      {courses.map((course) => {
        const lessonCount = course.modules.reduce((total, module) => total + module.lessons.length, 0);
        return (
          <View key={course.id} style={{ borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, overflow: 'hidden' }}>
            <View style={{ padding: 18, gap: 10 }}>
              <View style={{ alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 99, backgroundColor: course.status === 'published' ? palette.greenSoft : palette.peach }}>
                <Text selectable style={{ color: course.status === 'published' ? palette.green : palette.coral, fontSize: 10, fontWeight: '900' }}>
                  {course.status === 'published' ? 'PUBLIÉE' : 'BROUILLON'}
                </Text>
              </View>
              <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>{course.title}</Text>
              <Text selectable style={{ color: palette.muted, fontSize: 13 }}>
                {course.modules.length} module{course.modules.length === 1 ? '' : 's'} · {lessonCount} leçon{lessonCount === 1 ? '' : 's'} · {formatPrice(course.price, course.currency)}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: palette.line }}>
              <Link href={{ pathname: '/course-builder/[id]', params: { id: course.id } } as unknown as Href} asChild>
                <Pressable style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: palette.blue, fontWeight: '900' }}>Construire</Text>
                </Pressable>
              </Link>
              <Pressable onPress={() => void publish(course)} style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: palette.line }}>
                <Text style={{ color: palette.green, fontWeight: '900' }}>{course.status === 'published' ? 'Dépublier' : 'Publier'}</Text>
              </Pressable>
              <Pressable
                onPress={() => confirmRemove(course)}
                style={{ width: 76, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: palette.line }}>
                <Text style={{ color: palette.danger, fontWeight: '900' }}>Suppr.</Text>
              </Pressable>
            </View>
          </View>
        );
      })}

      {loadError ? <StateMessage title="Chargement impossible" message={loadError} actionLabel="Réessayer" onAction={reload} /> : null}
      {!courses.length && isLoading ? <LoadingView /> : null}
      {!courses.length && !isLoading && !loadError ? (
        <View style={{ padding: 30, borderRadius: 24, backgroundColor: palette.sand, alignItems: 'center', gap: 10 }}>
          <Text style={{ fontSize: 40 }}>▶</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 20, fontWeight: '900' }}>Aucune formation</Text>
          <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>Transforme ton expertise en un parcours simple, module après module.</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}
