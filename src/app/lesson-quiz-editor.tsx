import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { LoadingView, StateMessage } from '@/components/state-message';
import { layout, palette } from '@/constants/kreya-theme';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import type { LessonQuiz, QuizDraftQuestion } from '@/types/course';
import { confirmAction } from '@/utils/confirm';
import { courseApi } from '@/utils/course-api';

const MAX_QUESTIONS = 20;
const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
const emptyQuestion = (): QuizDraftQuestion => ({ prompt: '', options: ['', ''], correctIndex: 0, explanation: '' });
const input = { minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.canvas, color: palette.ink, paddingHorizontal: 13, paddingVertical: 11, fontSize: 15 } as const;

/** Problème à corriger avant d’enregistrer, ou null si le quiz est prêt. */
function draftProblem(questions: QuizDraftQuestion[]) {
  for (const [index, question] of questions.entries()) {
    const label = `Question ${index + 1}`;
    if (question.prompt.trim().length < 3) return `${label} : écris la question.`;
    const options = question.options.map((option) => option.trim());
    if (options.some((option) => !option)) return `${label} : remplis chaque réponse ou retire celles en trop.`;
    if (new Set(options.map((option) => option.toLowerCase())).size !== options.length) return `${label} : deux réponses sont identiques.`;
  }
  return null;
}

export default function LessonQuizEditorScreen() {
  const { lessonId, title } = useLocalSearchParams<{ courseId: string; lessonId: string; title?: string }>();
  const [questions, setQuestions] = useState<QuizDraftQuestion[] | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useRemoteLoad(courseApi.enabled && lessonId ? `quiz-editor.${lessonId}` : null, () => courseApi.quiz(lessonId), (quiz: LessonQuiz) => {
    if (!quiz.canManage) { setError('Seul le créateur de la formation peut modifier ce quiz.'); return; }
    setQuestions(quiz.questions.map((question) => ({ prompt: question.prompt, options: question.options, correctIndex: question.correctIndex ?? 0, explanation: question.explanation ?? '' })));
  });

  if (!questions) {
    if (load.error || error) return <StateMessage icon="?" title="Quiz indisponible" message={load.error ?? error ?? undefined} actionLabel="Réessayer" onAction={load.reload} />;
    return <LoadingView />;
  }

  const update = (index: number, change: Partial<QuizDraftQuestion>) => setQuestions(questions.map((question, position) => position === index ? { ...question, ...change } : question));
  const problem = draftProblem(questions);

  async function save() {
    if (problem || !questions) return;
    setIsSaving(true); setError(null);
    try {
      await courseApi.saveQuiz(lessonId, questions.map((question) => ({ ...question, prompt: question.prompt.trim(), options: question.options.map((option) => option.trim()), explanation: question.explanation.trim() })));
      router.back();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Enregistrement impossible.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: layout.pagePadding, gap: 16, paddingBottom: 42, width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center' }}>
      <View style={{ gap: 6 }}>
        <Text selectable style={{ color: palette.plum, fontSize: 12, fontWeight: '900' }}>QUIZ DE LA LEÇON</Text>
        <Text selectable style={{ color: palette.ink, fontSize: 25, fontWeight: '900' }}>{title || 'Leçon'}</Text>
        <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>
          Pose des questions simples sur l’essentiel de la leçon. Un apprenant réussit à partir de 70 % de bonnes réponses, et la leçon est alors cochée pour lui.
        </Text>
      </View>

      {questions.map((question, index) => (
        <View key={index} style={{ padding: 16, gap: 11, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: palette.plum, fontSize: 12, fontWeight: '900' }}>QUESTION {index + 1}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Retirer la question ${index + 1}`} hitSlop={8}
              onPress={() => confirmAction({ title: `Retirer la question ${index + 1} ?`, message: 'Elle sera supprimée quand tu enregistreras.', confirmLabel: 'Retirer', onConfirm: () => setQuestions(questions.filter((_, position) => position !== index)) })}>
              <Text style={{ color: palette.danger, fontSize: 12, fontWeight: '900' }}>Retirer</Text>
            </Pressable>
          </View>
          <TextInput accessibilityLabel={`Énoncé de la question ${index + 1}`} value={question.prompt} onChangeText={(prompt) => update(index, { prompt })} maxLength={300} multiline
            placeholder="Ex. Combien de photos mettre dans un catalogue pour commencer ?" placeholderTextColor="#8A958F" style={[input, { minHeight: 64, fontWeight: '700' }]} />
          <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>Réponses : touche la lettre de la bonne réponse</Text>
          {question.options.map((option, optionIndex) => {
            const isCorrect = question.correctIndex === optionIndex;
            return (
              <View key={optionIndex} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Pressable accessibilityRole="radio" accessibilityState={{ checked: isCorrect }} accessibilityLabel={`Réponse ${letters[optionIndex]} correcte`} onPress={() => update(index, { correctIndex: optionIndex })}
                  style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: isCorrect ? palette.green : palette.sand }}>
                  <Text style={{ color: isCorrect ? palette.white : palette.ink, fontWeight: '900' }}>{isCorrect ? '✓' : letters[optionIndex]}</Text>
                </Pressable>
                <TextInput accessibilityLabel={`Réponse ${letters[optionIndex]} de la question ${index + 1}`} value={option} maxLength={150}
                  onChangeText={(text) => update(index, { options: question.options.map((value, position) => position === optionIndex ? text : value) })}
                  placeholder={`Réponse ${letters[optionIndex]}`} placeholderTextColor="#8A958F"
                  style={[input, { flex: 1, borderColor: isCorrect ? palette.mint : palette.line, backgroundColor: isCorrect ? palette.greenSoft : palette.canvas }]} />
                {question.options.length > 2 ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Retirer la réponse ${letters[optionIndex]}`} hitSlop={8}
                    onPress={() => update(index, { options: question.options.filter((_, position) => position !== optionIndex), correctIndex: isCorrect ? 0 : question.correctIndex > optionIndex ? question.correctIndex - 1 : question.correctIndex })}>
                    <Text style={{ color: palette.muted, fontSize: 18, fontWeight: '900' }}>×</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
          {question.options.length < 6 ? (
            <Pressable accessibilityRole="button" onPress={() => update(index, { options: [...question.options, ''] })} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
              <Text style={{ color: palette.blue, fontWeight: '900' }}>＋ Ajouter une réponse</Text>
            </Pressable>
          ) : null}
          <TextInput accessibilityLabel={`Explication de la question ${index + 1}`} value={question.explanation} onChangeText={(explanation) => update(index, { explanation })} maxLength={500} multiline
            placeholder="Explication affichée après la réponse (facultatif)" placeholderTextColor="#8A958F" style={[input, { minHeight: 56 }]} />
        </View>
      ))}

      {questions.length < MAX_QUESTIONS ? (
        <Pressable accessibilityRole="button" onPress={() => setQuestions([...questions, emptyQuestion()])}
          style={{ minHeight: 56, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: palette.lilac, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.white }}>
          <Text style={{ color: palette.plum, fontWeight: '900' }}>＋ Ajouter une question</Text>
        </Pressable>
      ) : null}
      {!questions.length ? <Text selectable style={{ color: palette.muted, textAlign: 'center' }}>Pas encore de question. Enregistrer sans question retire le quiz de la leçon.</Text> : null}
      {problem && questions.length ? <Text selectable style={{ color: palette.muted, textAlign: 'center' }}>{problem}</Text> : null}
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}
      <PrimaryButton label={isSaving ? 'Enregistrement…' : 'Enregistrer le quiz'} onPress={() => void save()} disabled={Boolean(problem) || isSaving} />
      <Text selectable style={{ color: palette.muted, textAlign: 'center', fontSize: 12, lineHeight: 18 }}>Si tu changes les questions, les notes déjà obtenues par tes apprenants sont remises à zéro.</Text>
    </ScrollView>
  );
}
