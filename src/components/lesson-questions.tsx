import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Pill } from '@/components/ui/pill';
import { palette, softShadow } from '@/constants/kreya-theme';
import { useNowOnce } from '@/hooks/use-now';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import type { LessonAnswer, LessonQuestion, LessonQuestions } from '@/types/course';
import { confirmAction } from '@/utils/confirm';
import { courseApi } from '@/utils/course-api';
import { relativeTime } from '@/utils/relative-time';

const openReport = (targetType: 'lesson_question' | 'lesson_answer', targetId: string, title: string) =>
  router.push({ pathname: '/report-content', params: { targetType, targetId, title: title.length > 80 ? `${title.slice(0, 78).replace(/\s+\S*$/, '')}…` : title } } as unknown as Href);

const errorText = (caught: unknown, fallback: string) => caught instanceof Error ? caught.message : fallback;

/** Questions-réponses sous une leçon, comme sur Udemy. */
export function LessonQuestionsPanel({ lessonId, userId, userName }: { lessonId: string; userId?: string; userName?: string }) {
  const [data, setData] = useState<LessonQuestions | null>(null);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useRemoteLoad(courseApi.enabled && userId ? `lesson-questions.${lessonId}` : null, () => courseApi.questions(lessonId), setData);
  if (!courseApi.enabled || !userId) return null;

  const questions = data?.questions ?? [];
  const ready = draft.trim().length >= 3;
  const patch = (questionId: string, update: (question: LessonQuestion) => LessonQuestion | null) =>
    setData((current) => current && { ...current, questions: current.questions.flatMap((question) => {
      if (question.id !== questionId) return [question];
      const next = update(question);
      return next ? [next] : [];
    }) });

  async function ask() {
    if (!ready) return;
    setIsSending(true); setError(null);
    try {
      const question = await courseApi.ask(lessonId, draft.trim());
      setData((current) => ({ canManage: current?.canManage ?? false, questions: [question, ...(current?.questions ?? [])] }));
      setDraft('');
    } catch (caught) { setError(errorText(caught, 'Envoi impossible.')); }
    finally { setIsSending(false); }
  }

  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 3 }}>
        <Text selectable accessibilityRole="header" style={{ color: palette.ink, fontSize: 20, fontWeight: '900' }}>Questions sur cette leçon{questions.length ? ` · ${questions.length}` : ''}</Text>
        <Text selectable style={{ color: palette.muted, fontSize: 13, lineHeight: 19 }}>Bloqué quelque part ? Pose ta question : le créateur et les autres apprenants peuvent répondre.</Text>
      </View>

      <View style={{ padding: 14, gap: 10, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Avatar name={userName ?? 'Moi'} size={34} />
          <TextInput accessibilityLabel="Ta question" value={draft} onChangeText={setDraft} maxLength={2000} placeholder="Écris ta question…" placeholderTextColor="#8A958F" multiline textAlignVertical="top" style={{ flex: 1, minHeight: 64, color: palette.ink, fontSize: 15, lineHeight: 21 }} />
        </View>
        {error ? <Text accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{error}</Text> : null}
        <Pressable accessibilityRole="button" disabled={!ready || isSending} onPress={() => void ask()} style={{ alignSelf: 'flex-end', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 99, backgroundColor: ready ? palette.coral : '#C8CECA' }}>
          <Text style={{ color: palette.white, fontWeight: '900' }}>{isSending ? 'Envoi…' : 'Poser ma question'}</Text>
        </Pressable>
      </View>

      {load.error && !data ? (
        <Pressable accessibilityRole="button" onPress={load.reload} style={{ padding: 14, borderRadius: 16, backgroundColor: palette.peach }}>
          <Text style={{ color: palette.danger, fontWeight: '800' }}>{load.error} · Réessayer</Text>
        </Pressable>
      ) : null}
      {load.isLoading && !data ? <Text style={{ color: palette.muted }}>Chargement des questions…</Text> : null}
      {data && !questions.length ? <Text selectable style={{ color: palette.muted, textAlign: 'center', paddingVertical: 8 }}>Aucune question pour l’instant. Sois la première personne à demander !</Text> : null}

      {questions.map((question) => (
        <QuestionThread
          key={question.id}
          question={question}
          userId={userId}
          canManage={data?.canManage ?? false}
          onAnswered={(answer) => patch(question.id, (item) => ({ ...item, answers: [...item.answers, answer] }))}
          onResolved={(resolved) => patch(question.id, (item) => ({ ...item, resolved }))}
          onDeleted={() => patch(question.id, () => null)}
          onAnswerDeleted={(answerId) => patch(question.id, (item) => ({ ...item, answers: item.answers.filter((answer) => answer.id !== answerId) }))}
        />
      ))}
    </View>
  );
}

type ThreadProps = {
  question: LessonQuestion;
  userId: string;
  canManage: boolean;
  /** Formation et leçon, affichées dans la boîte du créateur. */
  context?: string;
  onAnswered: (answer: LessonAnswer) => void;
  onResolved: (resolved: boolean) => void;
  onDeleted: () => void;
  onAnswerDeleted: (answerId: string) => void;
};

/** Une question avec ses réponses, le champ « Répondre » et les actions permises. */
export function QuestionThread({ question, userId, canManage, context, onAnswered, onResolved, onDeleted, onAnswerDeleted }: ThreadProps) {
  const now = useNowOnce();
  const [isReplying, setIsReplying] = useState(Boolean(context));
  const [reply, setReply] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isMine = question.authorId === userId;
  const canResolve = isMine || canManage;

  async function run(action: () => Promise<void>, fallback: string) {
    setIsBusy(true); setError(null);
    try { await action(); }
    catch (caught) { setError(errorText(caught, fallback)); }
    finally { setIsBusy(false); }
  }

  const sendReply = () => run(async () => {
    const answer = await courseApi.answer(question.lessonId, question.id, reply.trim());
    setReply('');
    if (!context) setIsReplying(false);
    onAnswered(answer);
  }, 'Réponse impossible.');

  return (
    <View style={{ padding: 15, gap: 12, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: question.resolved ? palette.mint : palette.line }}>
      {context ? <Text numberOfLines={1} style={{ color: palette.green, fontSize: 12, fontWeight: '900' }}>{context}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Avatar name={question.authorName} size={34} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={{ color: palette.ink, fontSize: 13, fontWeight: '900' }}>{question.authorName}</Text>
            <Text style={{ color: palette.muted, fontSize: 11 }}>{relativeTime(question.createdAt, now)}</Text>
            {question.resolved ? <Pill label="✓ RÉSOLUE" tone="green" /> : null}
          </View>
          <Text selectable style={{ color: palette.ink, fontSize: 15, lineHeight: 22 }}>{question.content}</Text>
        </View>
      </View>

      {question.answers.map((answer) => (
        <View key={answer.id} style={{ marginLeft: 22, padding: 12, gap: 5, borderRadius: 16, borderTopLeftRadius: 5, backgroundColor: answer.byCreator ? palette.greenSoft : palette.canvas }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={{ color: palette.ink, fontSize: 13, fontWeight: '900' }}>{answer.authorName}</Text>
            {answer.byCreator ? <Pill label="CRÉATEUR" tone="green" /> : null}
            <Text style={{ color: palette.muted, fontSize: 11 }}>{relativeTime(answer.createdAt, now)}</Text>
            <View style={{ flex: 1 }} />
            {answer.authorId === userId || canManage ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Supprimer la réponse de ${answer.authorName}`} hitSlop={8} disabled={isBusy} onPress={() => confirmAction({ title: 'Supprimer cette réponse ?', message: 'Elle disparaîtra pour tout le monde.', confirmLabel: 'Supprimer', onConfirm: () => void run(async () => { await courseApi.deleteAnswer(question.lessonId, question.id, answer.id); onAnswerDeleted(answer.id); }, 'Suppression impossible.') })}>
                <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>Supprimer</Text>
              </Pressable>
            ) : null}
            {answer.authorId !== userId ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Signaler la réponse de ${answer.authorName}`} hitSlop={8} onPress={() => openReport('lesson_answer', answer.id, answer.content)}>
                <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>Signaler</Text>
              </Pressable>
            ) : null}
          </View>
          <Text selectable style={{ color: palette.ink, fontSize: 14, lineHeight: 21 }}>{answer.content}</Text>
        </View>
      ))}

      {isReplying ? (
        <View style={{ marginLeft: 22, gap: 8 }}>
          <TextInput accessibilityLabel={`Répondre à ${question.authorName}`} value={reply} onChangeText={setReply} maxLength={2000} autoFocus={!context} placeholder="Ta réponse…" placeholderTextColor="#8A958F" multiline textAlignVertical="top" style={{ minHeight: 56, padding: 11, borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.canvas, color: palette.ink, fontSize: 14, lineHeight: 20 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            {context ? null : <Action label="Annuler" onPress={() => { setIsReplying(false); setReply(''); }} />}
            <Pressable accessibilityRole="button" disabled={!reply.trim() || isBusy} onPress={() => void sendReply()} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, backgroundColor: reply.trim() ? palette.green : '#C8CECA' }}>
              <Text style={{ color: palette.white, fontSize: 13, fontWeight: '900' }}>{isBusy ? 'Envoi…' : 'Répondre'}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {error ? <Text accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{error}</Text> : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {!isReplying ? <Action label={`💬 Répondre${question.answers.length ? ` · ${question.answers.length}` : ''}`} onPress={() => setIsReplying(true)} /> : null}
        {canResolve ? <Action label={question.resolved ? 'Rouvrir' : '✓ Marquer résolue'} disabled={isBusy} onPress={() => void run(async () => { await courseApi.setResolved(question.lessonId, question.id, !question.resolved); onResolved(!question.resolved); }, 'Action impossible.')} /> : null}
        {!isMine ? <Action label="Signaler" onPress={() => openReport('lesson_question', question.id, question.content)} /> : null}
        {isMine || canManage ? <Action label="Supprimer" tone="danger" disabled={isBusy} onPress={() => confirmAction({ title: 'Supprimer cette question ?', message: 'Ses réponses seront supprimées aussi.', confirmLabel: 'Supprimer', onConfirm: () => void run(async () => { await courseApi.deleteQuestion(question.lessonId, question.id); onDeleted(); }, 'Suppression impossible.') })} /> : null}
      </View>
    </View>
  );
}

function Action({ label, onPress, disabled, tone }: { label: string; onPress: () => void; disabled?: boolean; tone?: 'danger' }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, backgroundColor: tone === 'danger' ? palette.peach : palette.sand, opacity: disabled ? 0.6 : 1 }}>
      <Text style={{ color: tone === 'danger' ? palette.danger : palette.ink, fontSize: 12, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}
