import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { palette, softShadow } from '@/constants/kreya-theme';
import { useNowOnce } from '@/hooks/use-now';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import type { LessonNote } from '@/types/lesson-note';
import { confirmAction } from '@/utils/confirm';
import { noteApi } from '@/utils/note-api';
import { relativeTime } from '@/utils/relative-time';

const errorText = (caught: unknown, fallback: string) => caught instanceof Error ? caught.message : fallback;

/** 75 → « 1:15 », 3725 → « 1:02:05 ». */
export function formatVideoTime(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

const byVideoTime = (a: LessonNote, b: LessonNote) =>
  (a.positionSeconds ?? Number.MAX_SAFE_INTEGER) - (b.positionSeconds ?? Number.MAX_SAFE_INTEGER) || a.createdAt.localeCompare(b.createdAt);

type Props = {
  courseId: string;
  lessonId: string;
  userId?: string;
  hasVideo: boolean;
  /** Moment de la vidéo en cours, en secondes, au moment d’enregistrer la note. */
  currentTime: () => number | null;
  onSeek: (seconds: number) => void;
};

/** Notes personnelles sous une leçon, comme sur Udemy : personne d’autre ne les voit. */
export function LessonNotesPanel({ courseId, lessonId, userId, hasVideo, currentTime, onSeek }: Props) {
  const [notes, setNotes] = useState<LessonNote[] | null>(null);
  const [draft, setDraft] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useRemoteLoad(noteApi.enabled && userId ? `lesson-notes.${lessonId}` : null, () => noteApi.list(lessonId), setNotes);
  if (!noteApi.enabled || !userId) return null;

  const ready = draft.trim().length > 0;
  const list = notes ?? [];

  async function save() {
    if (!ready) return;
    setIsSaving(true); setError(null);
    try {
      const time = hasVideo ? currentTime() : null;
      const note = await noteApi.add(lessonId, draft.trim(), time !== null && time >= 1 ? Math.floor(time) : null);
      setNotes((current) => [...(current ?? []), note].sort(byVideoTime));
      setDraft('');
    } catch (caught) { setError(errorText(caught, 'Enregistrement impossible.')); }
    finally { setIsSaving(false); }
  }

  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text selectable accessibilityRole="header" style={{ color: palette.ink, fontSize: 20, fontWeight: '900' }}>Mes notes{list.length ? ` · ${list.length}` : ''}</Text>
          <Text selectable style={{ color: palette.muted, fontSize: 13, lineHeight: 19 }}>
            {hasVideo ? 'Note une idée pendant la vidéo : le moment est gardé pour y revenir. ' : ''}Personne d’autre ne les voit.
          </Text>
        </View>
        <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/course-notes/[id]', params: { id: courseId } } as unknown as Href)} hitSlop={8}>
          <Text style={{ color: palette.green, fontWeight: '900', fontSize: 13 }}>Toutes ›</Text>
        </Pressable>
      </View>

      <View style={{ padding: 14, gap: 10, borderRadius: 20, backgroundColor: '#FFF8E6', borderWidth: 1, borderColor: palette.line, boxShadow: softShadow }}>
        <TextInput
          accessibilityLabel="Ta note"
          value={draft}
          onChangeText={setDraft}
          maxLength={2000}
          placeholder="Ce que je retiens de cette leçon…"
          placeholderTextColor="#8A958F"
          multiline
          textAlignVertical="top"
          style={{ minHeight: 64, color: palette.ink, fontSize: 15, lineHeight: 21 }}
        />
        {error ? <Text accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{error}</Text> : null}
        <Pressable accessibilityRole="button" disabled={!ready || isSaving} onPress={() => void save()} style={{ alignSelf: 'flex-end', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 99, backgroundColor: ready ? palette.green : '#C8CECA' }}>
          <Text style={{ color: palette.white, fontWeight: '900' }}>{isSaving ? 'Enregistrement…' : 'Enregistrer la note'}</Text>
        </Pressable>
      </View>

      {load.error && !notes ? (
        <Pressable accessibilityRole="button" onPress={load.reload} style={{ padding: 14, borderRadius: 16, backgroundColor: palette.peach }}>
          <Text style={{ color: palette.danger, fontWeight: '800' }}>{load.error} · Réessayer</Text>
        </Pressable>
      ) : null}
      {load.isLoading && !notes ? <Text style={{ color: palette.muted }}>Chargement de tes notes…</Text> : null}

      {list.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          onSeek={hasVideo ? onSeek : undefined}
          onChanged={(next) => setNotes((current) => (current ?? []).flatMap((item) => item.id !== note.id ? [item] : next ? [next] : []))}
        />
      ))}
    </View>
  );
}

/** Une note, avec son moment de vidéo, à modifier ou supprimer. Réutilisée sur la page « Mes notes ». */
export function NoteCard({ note, onSeek, onChanged }: { note: LessonNote; onSeek?: (seconds: number) => void; onChanged: (note: LessonNote | null) => void }) {
  const now = useNowOnce();
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(note.content);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edited = new Date(note.updatedAt).getTime() - new Date(note.createdAt).getTime() > 1000;

  async function saveEdit() {
    if (!draft.trim()) return;
    setIsBusy(true); setError(null);
    try { onChanged(await noteApi.update(note.id, draft.trim())); setIsEditing(false); }
    catch (caught) { setError(errorText(caught, 'Modification impossible.')); }
    finally { setIsBusy(false); }
  }

  function remove() {
    confirmAction({
      title: 'Supprimer cette note ?',
      message: 'Elle sera effacée définitivement.',
      confirmLabel: 'Supprimer',
      onConfirm: () => {
        setIsBusy(true); setError(null);
        noteApi.remove(note.id).then(() => onChanged(null), (caught: unknown) => { setError(errorText(caught, 'Suppression impossible.')); setIsBusy(false); });
      },
    });
  }

  return (
    <View style={{ padding: 14, gap: 8, borderRadius: 18, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, borderLeftWidth: 4, borderLeftColor: palette.yellow }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {note.positionSeconds !== null ? (
          onSeek ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Revoir la vidéo à ${formatVideoTime(note.positionSeconds)}`} onPress={() => onSeek(note.positionSeconds ?? 0)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, backgroundColor: palette.green }}>
              <Text style={{ color: palette.white, fontSize: 12, fontWeight: '900' }}>▶ {formatVideoTime(note.positionSeconds)}</Text>
            </Pressable>
          ) : (
            <Text style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, backgroundColor: palette.greenSoft, color: palette.green, fontSize: 12, fontWeight: '900' }}>{formatVideoTime(note.positionSeconds)}</Text>
          )
        ) : null}
        <Text style={{ color: palette.muted, fontSize: 12 }}>{relativeTime(note.createdAt, now)}{edited ? ' · modifiée' : ''}</Text>
      </View>
      {isEditing ? (
        <TextInput accessibilityLabel="Modifier la note" value={draft} onChangeText={setDraft} maxLength={2000} multiline autoFocus textAlignVertical="top" style={{ minHeight: 60, padding: 10, borderRadius: 12, backgroundColor: palette.canvas, color: palette.ink, fontSize: 15, lineHeight: 21 }} />
      ) : (
        <Text selectable style={{ color: palette.ink, fontSize: 15, lineHeight: 22 }}>{note.content}</Text>
      )}
      {error ? <Text accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{error}</Text> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 16 }}>
        {isEditing ? (
          <>
            <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => { setIsEditing(false); setDraft(note.content); }} hitSlop={8}>
              <Text style={{ color: palette.muted, fontWeight: '800' }}>Annuler</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={isBusy || !draft.trim()} onPress={() => void saveEdit()} hitSlop={8}>
              <Text style={{ color: palette.green, fontWeight: '900' }}>{isBusy ? 'Enregistrement…' : 'Enregistrer'}</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel="Modifier la note" disabled={isBusy} onPress={() => setIsEditing(true)} hitSlop={8}>
              <Text style={{ color: palette.green, fontWeight: '800' }}>Modifier</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Supprimer la note" disabled={isBusy} onPress={remove} hitSlop={8}>
              <Text style={{ color: palette.danger, fontWeight: '800' }}>Supprimer</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}
