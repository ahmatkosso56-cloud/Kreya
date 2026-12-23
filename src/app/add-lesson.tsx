import * as DocumentPicker from 'expo-document-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { useCourses } from '@/hooks/use-courses';
import { uploadLessonVideo } from '@/utils/cloud-upload';
import { courseApi } from '@/utils/course-api';
import { persistLocalFile } from '@/utils/persist-file';
import { showMessage } from '@/utils/confirm';

const MAX_VIDEO_SIZE = 500 * 1024 * 1024;

export default function AddLessonScreen() {
  const { courseId, moduleId } = useLocalSearchParams<{ courseId: string; moduleId: string }>();
  const { addLesson } = useCourses('teaching');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [video, setVideo] = useState<{ uri: string; name: string; mimeType?: string | null } | null>(null);
  // Vidéo déjà envoyée : si l’enregistrement échoue ensuite, on ne la renvoie pas.
  const [uploadedUri, setUploadedUri] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSave = title.trim().length >= 2 && !!video;

  async function pickVideo() {
    setIsPicking(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'video/*', copyToCacheDirectory: true, multiple: false });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      if (asset.size && asset.size > MAX_VIDEO_SIZE) {
        setError('Cette vidéo dépasse 500 Mo. Compresse-la ou découpe la leçon.');
        return;
      }
      setError(null);
      setUploadedUri(null);
      setVideo({ uri: courseApi.enabled ? asset.uri : persistLocalFile(asset.uri, asset.name, 'videos'), name: asset.name, mimeType: asset.mimeType });
    } catch {
      showMessage('Vidéo non ajoutée', 'Kreya n’a pas pu importer cette vidéo. Essaie un fichier MP4 plus léger.');
    } finally {
      setIsPicking(false);
    }
  }

  async function save() {
    if (!video) return;
    setIsSaving(true);
    setError(null);
    try {
      let videoUri = uploadedUri ?? video.uri;
      if (courseApi.enabled && !uploadedUri) {
        setProgress(0);
        videoUri = (await uploadLessonVideo(video, setProgress)).uri;
        setUploadedUri(videoUri);
      }
      await addLesson(courseId, moduleId, { title: title.trim(), description: description.trim(), videoUri, videoName: video.name });
      router.dismissTo({ pathname: '/course-builder/[id]', params: { id: courseId } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Ajout impossible.');
    } finally {
      setProgress(null);
      setIsSaving(false);
    }
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 42 }}>
      <View style={{ gap: 8 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 28, fontWeight: '900' }}>Nouvelle leçon</Text>
        <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Une leçon courte et ciblée est plus facile à terminer.</Text>
      </View>
      <TextInput
        accessibilityLabel="Titre de la leçon"
        value={title}
        onChangeText={setTitle}
        placeholder="Titre de la leçon"
        placeholderTextColor="#8A958F"
        style={{ minHeight: 54, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, color: palette.ink, paddingHorizontal: 16 }}
      />
      <TextInput
        accessibilityLabel="Description de la leçon"
        value={description}
        onChangeText={setDescription}
        placeholder="Ce que l’apprenant va comprendre…"
        placeholderTextColor="#8A958F"
        multiline
        textAlignVertical="top"
        style={{ minHeight: 110, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, color: palette.ink, padding: 16 }}
      />
      <Pressable
        onPress={pickVideo}
        disabled={isPicking || isSaving}
        style={{ padding: 20, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: video ? palette.mint : '#C9C4B9', backgroundColor: video ? palette.greenSoft : palette.sand, alignItems: 'center', gap: 8 }}>
        <Text style={{ fontSize: 30 }}>{video ? '✓' : '▶'}</Text>
        <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>{video?.name ?? 'Choisir une vidéo'}</Text>
        <Text selectable style={{ color: palette.muted, fontSize: 12 }}>MP4 recommandé · 500 Mo maximum · visible seulement par tes inscrits</Text>
      </Pressable>
      {progress !== null ? (
        <View style={{ gap: 7 }}>
          <View accessibilityRole="progressbar" style={{ height: 10, borderRadius: 99, backgroundColor: palette.sand, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(progress * 100)}%`, height: '100%', backgroundColor: palette.green }} />
          </View>
          <Text style={{ textAlign: 'center', color: palette.muted, fontSize: 12 }}>Envoi de la vidéo : {Math.round(progress * 100)} %. Garde l’application ouverte.</Text>
        </View>
      ) : null}
      <PrimaryButton label={isPicking ? 'Importation…' : progress !== null ? 'Envoi en cours…' : isSaving ? 'Ajout…' : 'Ajouter la leçon'} onPress={() => void save()} disabled={!canSave || isPicking || isSaving} />
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}
    </ScrollView>
  );
}
