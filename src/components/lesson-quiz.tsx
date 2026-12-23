import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ProgressBar } from '@/components/learning-cards';
import { palette, softShadow } from '@/constants/kreya-theme';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import type { CourseCertificate, LessonQuiz, QuizAttempt } from '@/types/course';
import { courseApi } from '@/utils/course-api';

type Props = {
  courseId: string;
  lessonId: string;
  lessonTitle: string;
  userId?: string;
  /** Le serveur a coché la leçon après un quiz réussi. */
  onLessonCompleted: (certificate: CourseCertificate | null) => void;
};

const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
const percentOf = (score: number, total: number) => total ? Math.round((score / total) * 100) : 0;

/** Quiz à choix multiples d’une leçon : une question à la fois, puis la correction. */
export function LessonQuizCard({ courseId, lessonId, lessonTitle, userId, onLessonCompleted }: Props) {
  const [quiz, setQuiz] = useState<LessonQuiz | null>(null);
  const [answers, setAnswers] = useState<number[] | null>(null);
  const [step, setStep] = useState(0);
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useRemoteLoad(courseApi.enabled && userId ? `lesson-quiz.${lessonId}` : null, () => courseApi.quiz(lessonId), setQuiz);
  if (!quiz) return null;

  const total = quiz.questions.length;
  const openEditor = () => router.push({ pathname: '/lesson-quiz-editor', params: { courseId, lessonId, title: lessonTitle } } as unknown as Href);

  if (!total) {
    if (!quiz.canManage) return null;
    return (
      <Pressable accessibilityRole="button" onPress={openEditor} style={{ padding: 18, gap: 6, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: palette.lilac, backgroundColor: palette.white }}>
        <Text style={{ color: palette.plum, fontSize: 12, fontWeight: '900' }}>QUIZ</Text>
        <Text style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>＋ Ajouter un quiz à cette leçon</Text>
        <Text style={{ color: palette.muted, lineHeight: 20 }}>Quelques questions à choix multiples pour que tes apprenants vérifient ce qu’ils ont retenu.</Text>
      </Pressable>
    );
  }

  const start = () => { setAnswers(Array(total).fill(-1)); setStep(0); setAttempt(null); setError(null); };

  async function submit(chosen: number[]) {
    setIsSending(true); setError(null);
    try {
      const result = await courseApi.submitQuiz(lessonId, chosen);
      setAttempt(result);
      setAnswers(null);
      setQuiz((current) => current && { ...current, result: result.result });
      if (result.lessonCompleted) onLessonCompleted(result.certificate);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Correction impossible.');
    } finally {
      setIsSending(false);
    }
  }

  const card = { padding: 18, gap: 14, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow } as const;

  // Question en cours
  if (answers) {
    const question = quiz.questions[step];
    const chosen = answers[step];
    const isLast = step === total - 1;
    return (
      <View style={card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: palette.plum, fontSize: 12, fontWeight: '900' }}>QUIZ · QUESTION {step + 1} SUR {total}</Text>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setAnswers(null)}><Text style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>Quitter</Text></Pressable>
        </View>
        <ProgressBar percent={percentOf(step + (chosen >= 0 ? 1 : 0), total)} color={palette.plum} track="#ECE9F8" />
        <Text selectable style={{ color: palette.ink, fontSize: 18, lineHeight: 25, fontWeight: '900' }}>{question.prompt}</Text>
        <View accessibilityRole="radiogroup" style={{ gap: 9 }}>
          {question.options.map((option, index) => {
            const selected = chosen === index;
            return (
              <Pressable key={index} accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={option}
                onPress={() => setAnswers(answers.map((value, position) => position === step ? index : value))}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 16, borderWidth: 1.5, borderColor: selected ? palette.plum : palette.line, backgroundColor: selected ? '#F1EEFC' : palette.white }}>
                <View style={{ width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? palette.plum : palette.sand }}>
                  <Text style={{ color: selected ? palette.white : palette.ink, fontWeight: '900' }}>{letters[index]}</Text>
                </View>
                <Text style={{ flex: 1, color: palette.ink, fontSize: 15, lineHeight: 21, fontWeight: selected ? '800' : '600' }}>{option}</Text>
              </Pressable>
            );
          })}
        </View>
        {error ? <Text accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{error}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {step > 0 ? (
            <Pressable accessibilityRole="button" onPress={() => setStep(step - 1)} style={{ flex: 1, minHeight: 50, borderRadius: 16, borderWidth: 1, borderColor: palette.line, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: palette.ink, fontWeight: '900' }}>‹ Précédente</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" disabled={chosen < 0 || isSending}
            onPress={() => { if (isLast) void submit(answers); else setStep(step + 1); }}
            style={{ flex: 2, minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: chosen < 0 ? '#C8CECA' : palette.plum }}>
            <Text style={{ color: palette.white, fontWeight: '900' }}>{isSending ? 'Correction…' : isLast ? 'Voir mon résultat' : 'Suivante ›'}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // Correction du dernier essai
  if (attempt) {
    const percent = percentOf(attempt.score, attempt.total);
    return (
      <View style={card}>
        <View accessibilityLiveRegion="polite" style={{ padding: 18, gap: 6, borderRadius: 20, backgroundColor: attempt.passed ? palette.green : palette.plum }}>
          <Text style={{ color: attempt.passed ? palette.yellow : palette.lilac, fontSize: 12, fontWeight: '900' }}>{attempt.passed ? 'QUIZ RÉUSSI' : 'PRESQUE !'}</Text>
          <Text style={{ color: palette.white, fontSize: 30, fontWeight: '900' }}>{attempt.score} / {attempt.total} · {percent} %</Text>
          <Text style={{ color: '#E8ECEA', lineHeight: 20 }}>
            {attempt.passed
              ? attempt.lessonCompleted ? 'Bravo, la leçon est validée.' : 'Bravo, tu maîtrises cette leçon.'
              : `Il faut ${quiz.passPercent} % pour valider. Relis la correction, puis réessaie.`}
          </Text>
        </View>
        {attempt.corrections.map((item, index) => {
          const question = quiz.questions.find((entry) => entry.id === item.questionId);
          if (!question) return null;
          return (
            <View key={item.questionId} style={{ gap: 6, paddingTop: index ? 12 : 0, borderTopWidth: index ? 1 : 0, borderTopColor: palette.line }}>
              <Text selectable style={{ color: palette.ink, fontWeight: '900', lineHeight: 21 }}>{item.correct ? '✓' : '✗'} {index + 1}. {question.prompt}</Text>
              {!item.correct ? <Text selectable style={{ color: palette.danger, lineHeight: 20 }}>Ta réponse : {question.options[item.chosen]}</Text> : null}
              <Text selectable style={{ color: palette.green, fontWeight: '800', lineHeight: 20 }}>Bonne réponse : {question.options[item.correctIndex]}</Text>
              {item.explanation ? <Text selectable style={{ color: palette.muted, lineHeight: 20 }}>{item.explanation}</Text> : null}
            </View>
          );
        })}
        <Pressable accessibilityRole="button" onPress={start} style={{ minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.sand }}>
          <Text style={{ color: palette.ink, fontWeight: '900' }}>↻ Refaire le quiz</Text>
        </Pressable>
      </View>
    );
  }

  // Présentation du quiz
  const result = quiz.result;
  return (
    <View style={[card, { backgroundColor: '#F6F4FD', borderColor: '#E4DFF7' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: palette.plum, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: palette.white, fontSize: 20, fontWeight: '900' }}>?</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: palette.plum, fontSize: 12, fontWeight: '900' }}>QUIZ DE LA LEÇON</Text>
          <Text style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>{total} question{total > 1 ? 's' : ''} · {quiz.passPercent} % pour réussir</Text>
        </View>
      </View>
      {result ? (
        <Text style={{ color: result.passed ? palette.green : palette.muted, fontWeight: '800' }}>
          {result.passed ? '✓ Réussi' : 'Pas encore réussi'} · meilleure note {result.bestScore} / {result.total} · {result.attempts} essai{result.attempts > 1 ? 's' : ''}
        </Text>
      ) : (
        <Text style={{ color: palette.muted, lineHeight: 20 }}>Vérifie ce que tu as retenu. Si tu réussis, la leçon est cochée pour toi.</Text>
      )}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable accessibilityRole="button" onPress={start} style={{ flex: 2, minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.plum }}>
          <Text style={{ color: palette.white, fontWeight: '900' }}>{result ? 'Refaire le quiz' : 'Commencer le quiz'}</Text>
        </Pressable>
        {quiz.canManage ? (
          <Pressable accessibilityRole="button" onPress={openEditor} style={{ flex: 1, minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D7D0F2', backgroundColor: palette.white }}>
            <Text style={{ color: palette.plum, fontWeight: '900' }}>Modifier</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
