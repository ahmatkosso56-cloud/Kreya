import { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { QuestionThread } from '@/components/lesson-questions';
import { LoadingView, StateMessage } from '@/components/state-message';
import { layout, palette } from '@/constants/kreya-theme';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { CreatorQuestion } from '@/types/course';
import { courseApi } from '@/utils/course-api';

/** Boîte du créateur : les questions des apprenants qui attendent sa réponse, les plus anciennes d’abord. */
export default function CreatorQuestionsScreen() {
  const { user } = useSession();
  const [questions, setQuestions] = useState<CreatorQuestion[] | null>(null);
  const [answeredCount, setAnsweredCount] = useState(0);
  const { isLoading, error, reload } = useRemoteLoad(courseApi.enabled && user ? `creator-questions.${user.id}` : null, () => courseApi.creatorQuestions(), setQuestions);
  // Une question traitée quitte la boîte : elle a une réponse du créateur, ou elle est résolue.
  const done = (id: string) => { setQuestions((list) => list?.filter((item) => item.id !== id) ?? null); setAnsweredCount((count) => count + 1); };

  if (!questions && isLoading) return <LoadingView />;
  if (!questions) return <StateMessage icon="?" title="Chargement impossible" message={error ?? undefined} actionLabel="Réessayer" onAction={reload} />;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: layout.pagePadding, paddingBottom: 42, alignItems: 'center' }}
      refreshControl={<RefreshControl refreshing={isLoading} onRefresh={reload} />}
    >
      <View style={{ width: '100%', maxWidth: layout.maxWidth, gap: 16 }}>
        <View style={{ gap: 6 }}>
          <Text selectable style={{ color: palette.ink, fontSize: 28, fontWeight: '900' }}>Questions des apprenants</Text>
          <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>
            {questions.length
              ? `${questions.length} question${questions.length > 1 ? 's attendent' : ' attend'} ta réponse. Répondre vite aide tes apprenants à finir ta formation.`
              : 'Tu as répondu à tout le monde.'}
          </Text>
        </View>
        {answeredCount ? <Text accessibilityLiveRegion="polite" style={{ padding: 12, borderRadius: 14, backgroundColor: palette.greenSoft, color: palette.green, fontWeight: '800' }}>✓ {answeredCount} question{answeredCount > 1 ? 's traitées' : ' traitée'}. Merci !</Text> : null}
        {!questions.length ? <StateMessage icon="✓" title="Aucune question en attente" message="Quand un apprenant pose une question sous une leçon, elle arrive ici et tu reçois une notification." /> : null}
        {questions.map((question) => (
          <QuestionThread
            key={question.id}
            question={question}
            userId={user?.id ?? ''}
            canManage
            context={`${question.courseTitle} · ${question.lessonTitle}`}
            onAnswered={() => done(question.id)}
            onResolved={(resolved) => { if (resolved) done(question.id); }}
            onDeleted={() => done(question.id)}
            onAnswerDeleted={() => undefined}
          />
        ))}
      </View>
    </ScrollView>
  );
}
