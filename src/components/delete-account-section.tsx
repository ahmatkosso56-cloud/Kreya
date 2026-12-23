import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import { useSession } from '@/providers/session-provider';
import { accountSecurityApi } from '@/utils/account-security-api';
import { confirmAction, showMessage } from '@/utils/confirm';

const inputStyle = { minHeight: 50, borderRadius: 15, borderWidth: 1, borderColor: palette.line, paddingHorizontal: 13, color: palette.ink, backgroundColor: palette.white } as const;

/** Suppression définitive du compte, exigée par les boutiques d’applications. */
export function DeleteAccountSection() {
  const { user, signOut } = useSession();
  const [isOpen, setIsOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user || user.role === 'admin') return null;
  const ready = Boolean(password) && confirmation.trim().toUpperCase() === 'SUPPRIMER';

  function askConfirmation() {
    confirmAction({
      title: 'Supprimer ton compte ?',
      message: 'Cette action est définitive. Tu perdras l’accès à tes achats et à tes formations.',
      confirmLabel: 'Supprimer',
      onConfirm: () => void remove(),
    });
  }

  async function remove() {
    setIsDeleting(true);
    setError(null);
    try {
      await accountSecurityApi.deleteAccount(password, confirmation.trim().toUpperCase());
      await signOut();
      showMessage('Compte supprimé', 'Ton compte et tes données personnelles ont été supprimés.');
      router.replace('/');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Suppression impossible.');
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <View style={{ padding: 18, gap: 12, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: '#F3C9C2' }}>
      <Text selectable style={{ color: palette.danger, fontSize: 18, fontWeight: '900' }}>Supprimer mon compte</Text>
      <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>
        Ton nom, ton e-mail, ta photo et tes préférences sont effacés, et tu perds l’accès à tes achats.
        {user.role === 'creator' ? ' Tes produits, formations et groupes sont retirés. Retire d’abord tout l’argent de ton wallet.' : ''}
        {' '}Les reçus de paiement sont gardés sans ton nom, comme la loi l’exige.
      </Text>
      {!isOpen ? (
        <Pressable accessibilityRole="button" onPress={() => setIsOpen(true)} style={{ minHeight: 48, borderRadius: 15, borderWidth: 1, borderColor: palette.danger, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: palette.danger, fontWeight: '900' }}>Je veux supprimer mon compte</Text>
        </Pressable>
      ) : (
        <>
          <TextInput accessibilityLabel="Mot de passe pour supprimer le compte" value={password} onChangeText={setPassword} secureTextEntry placeholder="Ton mot de passe" placeholderTextColor="#8A958F" style={inputStyle} />
          <TextInput accessibilityLabel="Écris SUPPRIMER pour confirmer" value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" autoCorrect={false} placeholder="Écris SUPPRIMER" placeholderTextColor="#8A958F" style={inputStyle} />
          {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800', lineHeight: 20 }}>{error}</Text> : null}
          <Pressable accessibilityRole="button" disabled={!ready || isDeleting} onPress={askConfirmation} style={{ minHeight: 52, borderRadius: 16, backgroundColor: palette.danger, alignItems: 'center', justifyContent: 'center', opacity: !ready || isDeleting ? 0.4 : 1 }}>
            <Text style={{ color: palette.white, fontWeight: '900' }}>{isDeleting ? 'Suppression…' : 'Supprimer définitivement'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={isDeleting} onPress={() => { setIsOpen(false); setPassword(''); setConfirmation(''); setError(null); }} style={{ padding: 8 }}>
            <Text style={{ color: palette.muted, fontWeight: '800', textAlign: 'center' }}>Annuler</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}
