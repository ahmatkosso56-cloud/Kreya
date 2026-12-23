import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { CourseCertificate } from '@/types/course';
import { courseApi } from '@/utils/course-api';

export default function CertificatesScreen() {
  const { user } = useSession();
  const [certificates, setCertificates] = useState<CourseCertificate[]>([]);
  const { isLoading, error, reload } = useRemoteLoad(courseApi.enabled && user ? `certificates.${user.id}` : null, () => courseApi.listCertificates(), setCertificates);

  if (isLoading && !certificates.length) return <LoadingView />;
  if (error && !certificates.length) return <StateMessage icon="!" title="Chargement impossible" message={error} actionLabel="Réessayer" onAction={reload} />;
  if (!certificates.length) return <StateMessage icon="🎓" title="Aucun certificat pour l’instant" message="Termine toutes les leçons d’une formation pour obtenir ton certificat de réussite." actionLabel="Mes formations" onAction={() => router.push('/my-courses' as Href)} />;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 42 }} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={reload} />}>
      <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Chaque certificat a un lien public : ajoute-le à ton CV ou partage-le sur WhatsApp et LinkedIn.</Text>
      {certificates.map((certificate) => (
        <Pressable key={certificate.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/certificate/[id]', params: { id: certificate.id } } as unknown as Href)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
          <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: palette.yellow, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 22 }}>🎓</Text></View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text selectable numberOfLines={2} style={{ color: palette.ink, fontWeight: '900' }}>{certificate.courseTitle}</Text>
            <Text selectable style={{ color: palette.muted, fontSize: 12 }}>{certificate.creatorName} · {new Date(certificate.issuedAt).toLocaleDateString('fr-FR')}</Text>
          </View>
          <Text style={{ color: palette.muted }}>›</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
