import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';

import { NoteCard } from '@/components/lesson-notes';
import { LoadingView, StateMessage } from '@/components/state-message';
import { layout, palette } from '@/constants/kreya-theme';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { CourseNotes, LessonNote } from '@/types/lesson-note';
import { noteApi } from '@/utils/note-api';

/** Retire accents et majuscules : « eleve » trouve « Élève ». */
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Toutes mes notes d’une formation, rangées dans l’ordre du programme. */
export default function CourseNotesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const [data, setData] = useState<CourseNotes | null>(null);
  const [query, setQuery] = useState('');
  const { isLoading, error, reload } = useRemoteLoad(noteApi.enabled && user && id ? `course-notes.${id}` : null, () => noteApi.forCourse(id), setData);

  if (isLoading && !data) return <LoadingView />;
  if (error && !data) return <StateMessage icon="!" title="Chargement impossible" message={error} actionLabel="Réessayer" onAction={reload} />;
  if (!data) return null;

  const openLesson = (lessonId: string, at?: number) =>
    router.push({ pathname: '/lesson-player', params: at === undefined ? { courseId: data.courseId, lessonId } : { courseId: data.courseId, lessonId, at: String(at) } } as unknown as Href);
  const changeNote = (lessonId: string, noteId: string, next: LessonNote | null) =>
    setData((current) => current && {
      ...current,
      total: current.total - (next ? 0 : 1),
      lessons: current.lessons
        .map((group) => group.lessonId !== lessonId ? group : { ...group, notes: group.notes.flatMap((note) => note.id !== noteId ? [note] : next ? [next] : []) })
        .filter((group) => group.notes.length),
    });

  const needle = fold(query.trim());
  const lessons = needle
    ? data.lessons.map((group) => ({ ...group, notes: group.notes.filter((note) => fold(note.content).includes(needle)) })).filter((group) => group.notes.length)
    : data.lessons;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: layout.pagePadding, gap: 18, paddingBottom: 42, width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center' }}
      refreshControl={<RefreshControl refreshing={isLoading} onRefresh={reload} />}>
      <Stack.Screen options={{ title: 'Mes notes' }} />
      <View style={{ gap: 6 }}>
        <Text selectable style={{ color: palette.green, fontSize: 12, fontWeight: '900' }}>MES NOTES · {data.total}</Text>
        <Text selectable accessibilityRole="header" style={{ color: palette.ink, fontSize: 24, lineHeight: 30, fontWeight: '900' }}>{data.courseTitle}</Text>
        <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Touche un moment pour revoir la vidéo à cet endroit. Personne d’autre ne voit tes notes.</Text>
      </View>

      {data.total ? (
        <TextInput
          accessibilityLabel="Chercher dans mes notes"
          value={query}
          onChangeText={setQuery}
          placeholder="Chercher dans mes notes…"
          placeholderTextColor="#8A958F"
          style={{ minHeight: 48, paddingHorizontal: 16, borderRadius: 16, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, color: palette.ink, fontSize: 15 }}
        />
      ) : (
        <StateMessage icon="📝" title="Aucune note pour l’instant" message="Pendant une leçon, écris ce que tu retiens dans « Mes notes » : tu les retrouveras toutes ici." />
      )}
      {data.total && !lessons.length ? <Text selectable style={{ color: palette.muted, textAlign: 'center' }}>Aucune note ne contient « {query.trim()} ».</Text> : null}

      {lessons.map((group) => (
        <View key={group.lessonId} style={{ gap: 10 }}>
          <Pressable accessibilityRole="link" accessibilityLabel={`Ouvrir la leçon ${group.lessonTitle}`} onPress={() => openLesson(group.lessonId)} style={{ gap: 2 }}>
            <Text numberOfLines={1} style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>{group.moduleTitle.toUpperCase()}</Text>
            <Text style={{ color: palette.ink, fontSize: 17, fontWeight: '900' }}>{group.lessonTitle} <Text style={{ color: palette.green }}>›</Text></Text>
          </Pressable>
          {group.notes.map((note) => (
            <NoteCard key={note.id} note={note} onSeek={(seconds) => openLesson(group.lessonId, seconds)} onChanged={(next) => changeNote(group.lessonId, note.id, next)} />
          ))}
        </View>
      ))}
    </ScrollView>
  );
}
