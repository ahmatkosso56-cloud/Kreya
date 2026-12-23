import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { useSession } from '@/providers/session-provider';
import { authApi } from '@/utils/auth-api';

export default function ResetPasswordScreen() {
  const { token = '' } = useLocalSearchParams<{ token?: string }>();
  const { user, signOut } = useSession();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = token.length > 10 && password.length >= 8 && password === confirmation;
  async function submit() {
    setIsSaving(true); setError(null);
    try { await authApi.resetPassword(token, password); if (user) await signOut(); router.replace('/login'); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Réinitialisation impossible.'); }
    finally { setIsSaving(false); }
  }
  return <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 22 }}><View style={{ gap: 7 }}><Text selectable style={{ color: palette.ink, fontSize: 29, fontWeight: '900' }}>Nouveau mot de passe</Text><Text selectable style={{ color: palette.muted }}>Utilise au moins 8 caractères.</Text></View>{[{ label: 'Nouveau mot de passe', value: password, setter: setPassword }, { label: 'Confirmer le mot de passe', value: confirmation, setter: setConfirmation }].map((field) => <View key={field.label} style={{ gap: 7 }}><Text selectable style={{ color: palette.ink, fontWeight: '800' }}>{field.label}</Text><TextInput value={field.value} onChangeText={field.setter} secureTextEntry accessibilityLabel={field.label} autoComplete="new-password" style={{ minHeight: 54, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, color: palette.ink, paddingHorizontal: 16 }} /></View>)}{token.length <= 10 ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>Ce lien est incomplet. Ouvre celui reçu par e-mail ou fais une nouvelle demande.</Text> : null}<PrimaryButton label={isSaving ? 'Enregistrement…' : 'Changer le mot de passe'} onPress={() => void submit()} disabled={isSaving || !valid} />{error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}</ScrollView>;
}
