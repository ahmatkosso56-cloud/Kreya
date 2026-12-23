import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import type { ReportReason, ReportTargetType } from '@/types/safety';
import { safetyApi } from '@/utils/safety-api';

const reasons: { id: ReportReason; label: string }[] = [
  { id: 'scam', label: 'Arnaque ou fraude' }, { id: 'inappropriate', label: 'Contenu inapproprié' },
  { id: 'harassment', label: 'Harcèlement ou menace' }, { id: 'copyright', label: 'Violation de droits d’auteur' },
  { id: 'misinformation', label: 'Information trompeuse' }, { id: 'other', label: 'Autre motif' },
];

export default function ReportContentScreen() {
  const params = useLocalSearchParams<{ targetType: ReportTargetType; targetId: string; title?: string }>();
  const [reason, setReason] = useState<ReportReason | null>(null); const [details, setDetails] = useState(''); const [isSending, setIsSending] = useState(false); const [success, setSuccess] = useState(false); const [error, setError] = useState<string | null>(null);
  async function submit() { if (!reason || !params.targetType || !params.targetId) return; setIsSending(true); setError(null); try { await safetyApi.report(params.targetType, params.targetId, reason, details); setSuccess(true); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Signalement impossible.'); } finally { setIsSending(false); } }
  if (success) return <View style={{ flex: 1, padding: 28, justifyContent: 'center', gap: 18, backgroundColor: palette.canvas }}><Text style={{ textAlign: 'center', fontSize: 46 }}>✓</Text><Text selectable style={{ textAlign: 'center', color: palette.ink, fontSize: 24, fontWeight: '900' }}>Signalement reçu</Text><Text selectable style={{ textAlign: 'center', color: palette.muted, lineHeight: 22 }}>Merci. Le contenu sera examiné sans informer son auteur de ton identité.</Text><PrimaryButton label="Revenir" onPress={() => router.back()} /></View>;
  return <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 40 }}><View style={{ gap: 7 }}><Text selectable style={{ color: palette.ink, fontSize: 25, fontWeight: '900' }}>Pourquoi signales-tu ce contenu ?</Text>{params.title ? <Text selectable numberOfLines={2} style={{ color: palette.muted }}>{params.title}</Text> : null}</View><View accessibilityRole="radiogroup" style={{ gap: 9 }}>{reasons.map((item) => <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: reason === item.id }} onPress={() => setReason(item.id)} style={{ padding: 16, borderRadius: 18, borderWidth: 1, borderColor: reason === item.id ? palette.green : palette.line, backgroundColor: reason === item.id ? palette.greenSoft : palette.white, flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: palette.ink, fontWeight: '800' }}>{item.label}</Text><Text style={{ color: palette.green }}>{reason === item.id ? '●' : '○'}</Text></Pressable>)}</View><View style={{ gap: 8 }}><Text selectable style={{ color: palette.ink, fontWeight: '900' }}>Détails facultatifs</Text><TextInput value={details} onChangeText={setDetails} maxLength={1000} multiline placeholder="Décris brièvement le problème…" placeholderTextColor="#8A958F" style={{ minHeight: 110, padding: 14, borderRadius: 17, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, color: palette.ink, textAlignVertical: 'top' }} /><Text style={{ textAlign: 'right', color: palette.muted, fontSize: 11 }}>{details.length}/1000</Text></View>{error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}<PrimaryButton label={isSending ? 'Envoi…' : 'Envoyer le signalement'} onPress={() => void submit()} disabled={!reason || isSending} /></ScrollView>;
}
