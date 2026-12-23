import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import { apiEnabled } from '@/utils/api-client';
import { uploadCover } from '@/utils/cloud-upload';

/** Choix d’une photo carrée, envoyée sur le stockage public de Kreya. */
export function AvatarField({ value, initial, label, onChange }: { value: string; initial: string; label: string; onChange: (uri: string) => void }) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick() {
    setError(null);
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: process.env.EXPO_OS === 'web' }).catch(() => null);
    const asset = result?.assets?.[0];
    if (!asset) return;
    setIsBusy(true);
    try {
      const uri = process.env.EXPO_OS === 'web' && asset.base64 ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}` : asset.uri;
      const uploaded = apiEnabled ? (await uploadCover(uri)).uri : uri;
      if (apiEnabled && !uploaded.startsWith('https://')) throw new Error('Le stockage public des images n’est pas encore configuré.');
      onChange(uploaded);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Photo non ajoutée.');
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: palette.ink, fontWeight: '800' }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, overflow: 'hidden', backgroundColor: palette.yellow, alignItems: 'center', justifyContent: 'center' }}>
          {value ? <Image source={{ uri: value }} contentFit="cover" style={{ width: '100%', height: '100%' }} /> : <Text style={{ color: palette.ink, fontSize: 24, fontWeight: '900' }}>{initial}</Text>}
        </View>
        {isBusy ? <ActivityIndicator color={palette.green} /> : (
          <>
            <Pressable accessibilityRole="button" onPress={() => void pick()} style={{ paddingHorizontal: 15, paddingVertical: 11, borderRadius: 15, backgroundColor: palette.greenSoft }}><Text style={{ color: palette.green, fontWeight: '900' }}>{value ? 'Changer' : 'Choisir une photo'}</Text></Pressable>
            {value ? <Pressable accessibilityRole="button" onPress={() => onChange('')} style={{ padding: 8 }}><Text style={{ color: palette.danger, fontWeight: '800' }}>Retirer</Text></Pressable> : null}
          </>
        )}
      </View>
      {error ? <Text accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{error}</Text> : null}
    </View>
  );
}
