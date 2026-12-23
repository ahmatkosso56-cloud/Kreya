import { Link, router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { formatPrice } from '@/data/mock-products';
import { useCourses } from '@/hooks/use-courses';
import { confirmAction } from '@/utils/confirm';

const toLines = (items?: string[]) => (items ?? []).join('\n');
const fromLines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);

const detailInput = { minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.canvas, color: palette.ink, padding: 14, fontSize: 15 } as const;

export default function CourseBuilderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { courses, isLoading, error: loadError, reload, addModule, updateDetails, removeModule, removeLesson, setLessonPreview } = useCourses('teaching');
  const [draft, setDraft] = useState<{ title: string; description: string; price: string; outcomes: string; requirements: string } | null>(null);
  const [isSavingDetails, setIsSavingDetails] = useState(false);
  const [moduleTitle, setModuleTitle] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const course = courses.find((item) => item.id === id);
  // Au retour de l’éditeur de quiz, le nombre de questions des leçons est à jour.
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  if (!course && isLoading) return <LoadingView />;
  if (!course) return <StateMessage icon="▶" title="Formation introuvable" message={loadError ?? undefined} actionLabel="Réessayer" onAction={reload} />;

  const canSaveDetails = !!draft && draft.title.trim().length >= 3 && draft.description.trim().length >= 10 && /^\d+$/.test(draft.price.trim());

  async function saveDetails() {
    if (!draft) return;
    setIsSavingDetails(true);
    setError(null);
    try {
      await updateDetails(course!.id, { title: draft.title.trim(), description: draft.description.trim(), price: Number(draft.price), learningOutcomes: fromLines(draft.outcomes), requirements: fromLines(draft.requirements) });
      setDraft(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Modification impossible.');
    } finally {
      setIsSavingDetails(false);
    }
  }

  function confirmRemoval(title: string, message: string, action: () => Promise<void>) {
    confirmAction({
      title, message, confirmLabel: 'Supprimer', onConfirm: () => {
        setError(null);
        void action().catch((caught) => setError(caught instanceof Error ? caught.message : 'Suppression impossible.'));
      },
    });
  }

  async function submitModule() {
    if (moduleTitle.trim().length < 2) return;
    setIsAdding(true);
    setError(null);
    try {
      await addModule(course!.id, moduleTitle.trim());
      setModuleTitle('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Ajout impossible.');
    } finally {
      setIsAdding(false);
    }
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 42 }}>
      <View style={{ gap: 6 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 27, fontWeight: '900' }}>{course.title}</Text>
        <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>{formatPrice(course.price, course.currency)} · Organise le contenu dans l’ordre naturel d’apprentissage. Touche « Aperçu » sur une leçon pour la rendre visible avant l’achat.</Text>
        {!draft ? (
          <Pressable accessibilityRole="button" onPress={() => setDraft({ title: course.title, description: course.description, price: String(course.price), outcomes: toLines(course.learningOutcomes), requirements: toLines(course.requirements) })} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
            <Text style={{ color: palette.blue, fontWeight: '900' }}>Modifier la présentation : titre, prix, objectifs, prérequis</Text>
          </Pressable>
        ) : null}
      </View>
      {draft ? (
        <View style={{ padding: 16, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 10 }}>
          <TextInput accessibilityLabel="Titre de la formation" value={draft.title} onChangeText={(title) => setDraft({ ...draft, title })} style={detailInput} />
          <TextInput accessibilityLabel="Description de la formation" value={draft.description} onChangeText={(description) => setDraft({ ...draft, description })} multiline textAlignVertical="top" style={[detailInput, { minHeight: 110 }]} />
          <TextInput accessibilityLabel="Prix en FCFA, 0 pour gratuit" value={draft.price} onChangeText={(price) => setDraft({ ...draft, price })} keyboardType="numeric" style={detailInput} />
          <Text style={{ color: palette.ink, fontWeight: '800', marginTop: 4 }}>Ce que l’apprenant va apprendre</Text>
          <TextInput accessibilityLabel="Ce que l’apprenant va apprendre, un point par ligne" value={draft.outcomes} onChangeText={(outcomes) => setDraft({ ...draft, outcomes })} placeholder={'Un point par ligne, 8 au maximum\nEx. Créer sa première boutique en ligne'} placeholderTextColor="#8A958F" multiline textAlignVertical="top" style={[detailInput, { minHeight: 96 }]} />
          <Text style={{ color: palette.ink, fontWeight: '800', marginTop: 4 }}>Prérequis</Text>
          <TextInput accessibilityLabel="Prérequis, un point par ligne" value={draft.requirements} onChangeText={(requirements) => setDraft({ ...draft, requirements })} placeholder={'Un point par ligne\nEx. Avoir un smartphone'} placeholderTextColor="#8A958F" multiline textAlignVertical="top" style={[detailInput, { minHeight: 76 }]} />
          <PrimaryButton label={isSavingDetails ? 'Enregistrement…' : 'Enregistrer'} onPress={() => void saveDetails()} disabled={!canSaveDetails || isSavingDetails} />
          <Pressable accessibilityRole="button" onPress={() => setDraft(null)} style={{ padding: 8 }}><Text style={{ textAlign: 'center', color: palette.muted, fontWeight: '800' }}>Annuler</Text></Pressable>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <TextInput
          accessibilityLabel="Titre du nouveau module"
          value={moduleTitle}
          onChangeText={setModuleTitle}
          placeholder="Ex. Les bases"
          placeholderTextColor="#8A958F"
          style={{ flex: 1, minHeight: 52, borderRadius: 17, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, color: palette.ink, paddingHorizontal: 15 }}
        />
        <Pressable onPress={() => void submitModule()} disabled={isAdding} style={{ width: 54, borderRadius: 17, backgroundColor: palette.coral, alignItems: 'center', justifyContent: 'center', opacity: isAdding ? 0.6 : 1 }}>
          <Text style={{ color: palette.white, fontSize: 24, fontWeight: '900' }}>＋</Text>
        </Pressable>
      </View>
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}

      {course.modules.map((module, moduleIndex) => (
        <View key={module.id} style={{ borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, overflow: 'hidden' }}>
          <View style={{ padding: 16, backgroundColor: palette.greenSoft, gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text selectable style={{ color: palette.green, fontSize: 11, fontWeight: '900' }}>MODULE {moduleIndex + 1}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Supprimer le module ${module.title}`} hitSlop={10} onPress={() => confirmRemoval(`Supprimer « ${module.title} » ?`, 'Ses leçons seront supprimées aussi.', () => removeModule(course.id, module.id))}>
                <Text style={{ color: palette.danger, fontSize: 12, fontWeight: '900' }}>Supprimer</Text>
              </Pressable>
            </View>
            <Text selectable style={{ color: palette.ink, fontSize: 17, fontWeight: '900' }}>{module.title}</Text>
          </View>
          {module.lessons.map((lesson, lessonIndex) => (
            <View key={lesson.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderTopWidth: 1, borderTopColor: palette.line }}>
              <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: palette.blueSoft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: palette.blue, fontWeight: '900' }}>▶</Text></View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>{lessonIndex + 1}. {lesson.title}</Text>
                <Text selectable numberOfLines={1} style={{ color: palette.muted, fontSize: 12 }}>{lesson.videoName || 'Sans vidéo'}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={`Quiz de la leçon ${lesson.title}`} hitSlop={6} onPress={() => router.push({ pathname: '/lesson-quiz-editor', params: { courseId: course.id, lessonId: lesson.id, title: lesson.title } } as unknown as Href)} style={{ alignSelf: 'flex-start', marginTop: 2 }}>
                  <Text style={{ color: palette.plum, fontSize: 12, fontWeight: '900' }}>{lesson.quizCount ? `? Quiz · ${lesson.quizCount} question${lesson.quizCount > 1 ? 's' : ''}` : '＋ Ajouter un quiz'}</Text>
                </Pressable>
              </View>
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: Boolean(lesson.isPreview) }}
                accessibilityLabel={`Aperçu gratuit pour ${lesson.title}`}
                onPress={() => { setError(null); void setLessonPreview(course.id, module.id, lesson.id, !lesson.isPreview).catch((caught) => setError(caught instanceof Error ? caught.message : 'Modification impossible.')); }}
                style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, borderWidth: 1, borderColor: lesson.isPreview ? palette.blue : palette.line, backgroundColor: lesson.isPreview ? palette.blueSoft : palette.white }}>
                <Text style={{ color: lesson.isPreview ? palette.blue : palette.muted, fontSize: 11, fontWeight: '900' }}>{lesson.isPreview ? '✓ Aperçu' : 'Aperçu'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Supprimer la leçon ${lesson.title}`} hitSlop={10} onPress={() => confirmRemoval(`Supprimer « ${lesson.title} » ?`, 'La progression des apprenants sur cette leçon sera perdue.', () => removeLesson(course.id, module.id, lesson.id))}>
                <Text style={{ color: palette.danger, fontSize: 18, fontWeight: '900' }}>×</Text>
              </Pressable>
            </View>
          ))}
          <Link href={{ pathname: '/add-lesson', params: { courseId: course.id, moduleId: module.id } } as unknown as Href} asChild>
            <Pressable style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: palette.line }}>
              <Text style={{ color: palette.coral, fontWeight: '900' }}>＋ Ajouter une leçon</Text>
            </Pressable>
          </Link>
        </View>
      ))}

      <View style={{ gap: 8 }}>
        <PrimaryButton
          label="Terminer et voir mes formations"
          onPress={() => router.dismissTo('/creator-courses')}
        />
        <Text selectable style={{ color: palette.muted, textAlign: 'center', fontSize: 12, lineHeight: 18 }}>
          Tu pourras publier la formation depuis la liste après avoir vérifié ses leçons.
        </Text>
      </View>
    </ScrollView>
  );
}
