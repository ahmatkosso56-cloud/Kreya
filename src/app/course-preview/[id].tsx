import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { CourseCurriculum, LearningOutcomes, Requirements } from '@/components/course-outline-sections';
import { CreatorLink } from '@/components/creator-link';
import { PrimaryButton } from '@/components/primary-button';
import { ShareButton } from '@/components/share-button';
import { ReviewSection } from '@/components/review-section';
import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { formatPrice } from '@/data/mock-products';
import { useCourses } from '@/hooks/use-courses';
import { useCatalogItem } from '@/hooks/use-catalog-item';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { CourseOutline } from '@/types/course';
import { catalogApi } from '@/utils/catalog-api';
import { courseApi } from '@/utils/course-api';
import { analyticsApi } from '@/utils/analytics-api';
import { setPendingRoute } from '@/utils/home-route';

export default function CoursePreviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const { item: course, isLoading, error: loadError, reload } = useCatalogItem('course', id);
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { courses } = useCourses('learning');
  const enrolledCourse = id ? courses.find((item) => item.id === id) : undefined;
  const [outline, setOutline] = useState<CourseOutline | null>(null);
  useRemoteLoad(courseApi.enabled && id ? `course-outline.${id}` : null, () => courseApi.getOutline(id), setOutline);

  const isSignedIn = Boolean(user);
  useEffect(() => { if (id && isSignedIn && analyticsApi.enabled) void analyticsApi.trackView('course', id).catch(() => {}); }, [id, isSignedIn]);

  async function joinFreeCourse() {
    if (!course) return;
    setIsJoining(true); setError(null);
    try { await catalogApi.enrollFreeCourse(course.id); router.replace({ pathname: '/course/[id]', params: { id: course.id } } as Href); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Inscription impossible.'); }
    finally { setIsJoining(false); }
  }

  function handleAccess() {
    if (!course) return;
    if (!user) {
      setPendingRoute({ pathname: '/course-preview/[id]', params: { id: course.id } });
      router.push('/login');
      return;
    }
    if (enrolledCourse) { router.push({ pathname: '/course/[id]', params: { id: course.id } } as Href); return; }
    if (course.price > 0) { router.push({ pathname: '/checkout/[productId]', params: { productId: course.id, itemType: 'course' } } as Href); return; }
    void joinFreeCourse();
  }

  if (!course && isLoading) return <LoadingView />;
  if (!course) return <StateMessage icon="▶" title="Formation indisponible" message={loadError ?? 'Elle n’est plus proposée.'} actionLabel="Réessayer" onAction={reload} />;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 42 }}>
      <View style={{ minHeight: 210, padding: 24, borderRadius: 30, backgroundColor: palette.greenSoft, justifyContent: 'space-between' }}>
        <Text style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, backgroundColor: palette.white, color: palette.green, fontWeight: '900' }}>FORMATION</Text>
        <Text style={{ alignSelf: 'center', fontSize: 72, color: palette.green }}>▶</Text>
        <Text style={{ color: palette.green, fontWeight: '800' }}>{course.moduleCount} module{course.moduleCount === 1 ? '' : 's'} · {course.lessonCount} leçon{course.lessonCount === 1 ? '' : 's'}</Text>
      </View>
      <View style={{ gap: 8 }}><Text selectable style={{ color: palette.ink, fontSize: 30, lineHeight: 37, fontWeight: '900' }}>{course.title}</Text><CreatorLink name={course.creatorName} slug={course.creatorSlug} prefix="Créée par" /><View style={{ alignSelf: 'flex-start' }}><ShareButton title={course.title} path={`/course-preview/${course.id}`} /></View></View>
      {outline ? <LearningOutcomes items={outline.learningOutcomes} /> : null}
      <View style={{ padding: 18, gap: 14, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: palette.muted }}>Prix</Text><Text style={{ color: palette.ink, fontSize: 21, fontWeight: '900' }}>{course.price === 0 ? 'Gratuit' : formatPrice(course.price, course.currency)}</Text></View>
        <PrimaryButton label={enrolledCourse ? 'Ouvrir la formation' : course.price === 0 ? (isJoining ? 'Inscription…' : 'Rejoindre gratuitement') : 'Acheter cette formation'} onPress={handleAccess} disabled={isJoining} />
        {course.price > 0 ? <Text selectable style={{ textAlign: 'center', color: palette.muted, lineHeight: 20 }}>L’inscription sera créée automatiquement après confirmation du paiement.</Text> : null}
        {error ? <Text selectable accessibilityRole="alert" style={{ textAlign: 'center', color: palette.danger, fontWeight: '800' }}>{error}</Text> : null}
      </View>
      <View style={{ height: 1, backgroundColor: palette.line }} />
      <View style={{ gap: 9 }}><Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '800' }}>À propos</Text><Text selectable style={{ color: palette.muted, fontSize: 16, lineHeight: 25 }}>{course.description}</Text></View>
      {outline ? <CourseCurriculum courseId={course.id} outline={outline} /> : null}
      {outline ? <Requirements items={outline.requirements} /> : null}
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/report-content', params: { targetType: 'course', targetId: course.id, title: course.title } } as Href)} style={{ padding: 12 }}><Text style={{ textAlign: 'center', color: palette.danger, fontWeight: '800' }}>Signaler cette formation</Text></Pressable>
      <ReviewSection type="course" itemId={course.id} />
    </ScrollView>
  );
}
