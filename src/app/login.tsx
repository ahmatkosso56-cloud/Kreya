import { Link, router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { AuthField } from '@/components/auth-field';
import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { useSession, type PublicUserRole } from '@/providers/session-provider';
import { takeRouteAfterLogin } from '@/utils/home-route';

const remoteAuthEnabled = Boolean(process.env.EXPO_PUBLIC_API_URL);

export default function LoginScreen() {
  const { signIn } = useSession();
  const [email, setEmail] = useState(remoteAuthEnabled ? '' : 'mariam@kreya.app');
  const [password, setPassword] = useState(remoteAuthEnabled ? '' : 'demo1234');
  const [role, setRole] = useState<PublicUserRole>('client');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const canSubmit = email.includes('@') && password.length >= 8 && !isSubmitting;

  async function submit() {
    setIsSubmitting(true);
    setError(null);
    try {
      const authenticatedUser = await signIn(email, password, role);
      router.replace(takeRouteAfterLogin(authenticatedUser));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Connexion impossible.');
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
      <View style={{ gap: 7 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 30, fontWeight: '900' }}>
          Heureux de te revoir
        </Text>
        <Text selectable style={{ color: palette.muted, fontSize: 15, lineHeight: 22 }}>
          Connecte-toi pour retrouver ton activité.
        </Text>
      </View>

      {!remoteAuthEnabled ? <View style={{ flexDirection: 'row', gap: 10 }}>
        {(['client', 'creator'] as const).map((item) => {
          const selected = role === item;
          return (
            <Pressable
              key={item}
              accessibilityRole="button"
              onPress={() => setRole(item)}
              style={{
                flex: 1,
                minHeight: 48,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 16,
                backgroundColor: selected ? palette.green : palette.white,
                borderWidth: 1,
                borderColor: selected ? palette.green : palette.line,
              }}>
              <Text style={{ color: selected ? palette.white : palette.ink, fontWeight: '800' }}>
                {item === 'client' ? 'Apprenant' : 'Créateur'}
              </Text>
            </Pressable>
          );
        })}
      </View> : null}

      <View style={{ gap: 18 }}>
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
          autoComplete="current-password"
        />
        {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{error}</Text> : null}
      </View>

      <View style={{ gap: 14 }}>
        <PrimaryButton label={isSubmitting ? 'Connexion…' : 'Se connecter'} onPress={submit} disabled={!canSubmit} />
        <Text selectable style={{ textAlign: 'center', color: palette.muted, fontSize: 12 }}>
          {remoteAuthEnabled ? 'Un seul compte pour apprendre et pour vendre.' : 'Mode démonstration : les identifiants sont préremplis.'}
        </Text>
      </View>

      <Link href={'/forgot-password' as Href} asChild><Pressable style={{ padding: 10 }}><Text style={{ textAlign: 'center', color: palette.blue, fontWeight: '800' }}>Mot de passe oublié ?</Text></Pressable></Link>

      <Link href="/choose-role" asChild>
        <Pressable style={{ padding: 12 }}>
          <Text style={{ textAlign: 'center', color: palette.green, fontWeight: '800' }}>
            Créer un nouveau compte
          </Text>
        </Pressable>
      </Link>
    </ScrollView>
  );
}
