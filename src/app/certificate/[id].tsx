import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { ShareButton } from '@/components/share-button';
import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import type { CourseCertificate } from '@/types/course';
import { courseApi } from '@/utils/course-api';

const formatDate = (value: string) => new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Page publique : n’importe qui peut vérifier un certificat avec son lien. */
export default function CertificateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [certificate, setCertificate] = useState<CourseCertificate | null>(null);
  const { isLoading, error, reload } = useRemoteLoad(courseApi.enabled && id ? `certificate.${id}` : null, () => courseApi.getCertificate(id), setCertificate);

  if (!certificate && isLoading) return <LoadingView />;
  if (!certificate) return <StateMessage icon="✕" title="Certificat introuvable" message={error ?? 'Ce lien ne correspond à aucun certificat délivré par Kreya.'} actionLabel="Réessayer" onAction={reload} />;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 42 }}>
      <View style={{ padding: 8, borderRadius: 30, backgroundColor: palette.green }}>
        <View style={{ paddingVertical: 34, paddingHorizontal: 22, borderRadius: 24, borderWidth: 2, borderColor: palette.yellow, backgroundColor: palette.white, alignItems: 'center', gap: 14 }}>
          <Text style={{ color: palette.coral, fontSize: 13, letterSpacing: 3, fontWeight: '900' }}>KREYA</Text>
          <Text selectable style={{ color: palette.green, fontSize: 24, lineHeight: 30, fontWeight: '900', textAlign: 'center' }}>Certificat de réussite</Text>
          <View style={{ width: 60, height: 3, borderRadius: 2, backgroundColor: palette.yellow }} />
          <Text selectable style={{ color: palette.muted, fontSize: 15 }}>Ce certificat atteste que</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 30, lineHeight: 36, fontWeight: '900', textAlign: 'center' }}>{certificate.learnerName}</Text>
          <Text selectable style={{ color: palette.muted, fontSize: 15 }}>a terminé la formation</Text>
          <Text selectable style={{ color: palette.green, fontSize: 21, lineHeight: 28, fontWeight: '900', textAlign: 'center' }}>« {certificate.courseTitle} »</Text>
          <Text selectable style={{ color: palette.muted, fontSize: 14, textAlign: 'center' }}>proposée par {certificate.creatorName} · {certificate.lessonCount} leçon{certificate.lessonCount === 1 ? '' : 's'} suivie{certificate.lessonCount === 1 ? '' : 's'}</Text>
          <View style={{ marginTop: 10, alignItems: 'center', gap: 4 }}>
            <Text selectable style={{ color: palette.ink, fontWeight: '800' }}>Délivré le {formatDate(certificate.issuedAt)}</Text>
            <Text selectable style={{ color: palette.muted, fontSize: 11 }}>N° {certificate.id}</Text>
          </View>
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 18, backgroundColor: palette.greenSoft }}>
        <Text style={{ color: palette.green, fontSize: 20, fontWeight: '900' }}>✓</Text>
        <Text selectable style={{ flex: 1, color: palette.green, lineHeight: 20, fontWeight: '700' }}>Certificat authentique : il a été délivré par Kreya après que l’apprenant a terminé toutes les leçons.</Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
        <ShareButton title={`Certificat : ${certificate.courseTitle}`} path={`/certificate/${certificate.id}`} />
        {Platform.OS === 'web' ? (
          <Pressable accessibilityRole="button" onPress={() => window.print()} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 99, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, justifyContent: 'center' }}>
            <Text style={{ color: palette.green, fontWeight: '900' }}>⎙ Imprimer ou PDF</Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}
