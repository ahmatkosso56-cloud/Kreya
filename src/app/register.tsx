import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { AuthField } from '@/components/auth-field';
import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { useSession, type PublicUserRole } from '@/providers/session-provider';
import { takeRouteAfterLogin } from '@/utils/home-route';

export default function RegisterScreen() {
  const { role: roleParam } = useLocalSearchParams<{ role?: string }>();
  const role: PublicUserRole = roleParam === 'creator' ? 'creator' : 'client';
  const { register } = useSession();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const canSubmit = name.trim().length >= 2 && email.includes('@') && password.length >= 8 && !isSubmitting;

  async function submit() {
    setIsSubmitting(true);
    setError(null);
    try {
      const newUser = await register(name, email, password, role);
      router.replace(takeRouteAfterLogin(newUser));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Création du compte impossible.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 24, paddingBottom: 40 }}>
      <View style={{ gap: 8 }}>
        <View
          style={{
            alignSelf: 'flex-start',
            borderRadius: 99,
            paddingHorizontal: 12,
            paddingVertical: 7,
            backgroundColor: role === 'creator' ? palette.peach : palette.blueSoft,
          }}>
          <Text
            selectable
            style={{ color: role === 'creator' ? palette.coral : palette.blue, fontSize: 12, fontWeight: '900' }}>
            ESPACE {role === 'creator' ? 'CRÉATEUR' : 'APPRENANT'}
          </Text>
        </View>
        <Text selectable style={{ color: palette.ink, fontSize: 30, lineHeight: 36, fontWeight: '900' }}>
          Commence ton aventure Kreya
        </Text>
        <Text selectable style={{ color: palette.muted, fontSize: 15, lineHeight: 22 }}>
          Quelques informations suffisent pour créer ton espace.
        </Text>
      </View>

      <View style={{ gap: 18 }}>
        <AuthField label="Nom complet" placeholder="Ton nom" value={name} onChangeText={setName} />
        <AuthField
          label="Adresse email"
          placeholder="toi@exemple.com"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
        />
        <AuthField
          label="Mot de passe"
          placeholder="8 caractères minimum"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
        />
        {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{error}</Text> : null}
      </View>

      <PrimaryButton label={isSubmitting ? 'Création…' : 'Créer mon compte'} onPress={submit} disabled={!canSubmit} />
      <Text selectable style={{ textAlign: 'center', color: palette.muted, fontSize: 12, lineHeight: 18 }}>
        En continuant, tu acceptes les conditions d’utilisation de Kreya.
      </Text>
    </ScrollView>
  );
}
