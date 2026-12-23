import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { authApi } from '@/utils/auth-api';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  async function submit() {
    setIsSending(true); setMessage(null); setFailed(false);
    try {
      const result = await authApi.forgotPassword(email.trim());
      if (result.resetToken) { router.push({ pathname: '/reset-password', params: { token: result.resetToken } } as unknown as Href); return; }
      setMessage('Si ce compte existe, un email de réinitialisation a été envoyé.');
    } catch (error) { setFailed(true); setMessage(error instanceof Error ? error.message : 'Demande impossible.'); }
    finally { setIsSending(false); }
  }
  return <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 22 }}><View style={{ gap: 7 }}><Text selectable style={{ color: palette.ink, fontSize: 29, fontWeight: '900' }}>Mot de passe oublié</Text><Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Entre ton adresse email pour recevoir un lien valable 30 minutes.</Text></View><TextInput accessibilityLabel="Adresse email" autoComplete="email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="toi@exemple.com" placeholderTextColor="#8A958F" style={{ minHeight: 54, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, color: palette.ink, paddingHorizontal: 16 }} /><PrimaryButton label={isSending ? 'Envoi…' : 'Continuer'} onPress={() => void submit()} disabled={isSending || !email.includes('@')} />{message ? <Text selectable accessibilityRole="alert" style={{ color: failed ? palette.danger : palette.green, textAlign: 'center', fontWeight: '800' }}>{message}</Text> : null}</ScrollView>;
}
