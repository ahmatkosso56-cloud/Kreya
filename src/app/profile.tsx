import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { AvatarField } from '@/components/avatar-field';
import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { useSession } from '@/providers/session-provider';

export default function ProfileScreen() {
  const { user, signOut, updateProfile, openAdmin } = useSession();
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSignOut() {
    await signOut();
    router.replace('/');
  }

  async function saveProfile() {
    setIsSaving(true); setMessage(null);
    try { await updateProfile({ name: name.trim(), phone: phone.trim() || null, avatarUrl: avatarUrl.trim() || null }); setMessage('Profil enregistré.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Enregistrement impossible.'); }
    finally { setIsSaving(false); }
  }

  async function showAdmin() {
    await openAdmin();
    router.replace('/admin');
  }

  const menuItems: { label: string; href?: Href }[] = [
    { label: 'Mes paiements', href: '/transactions' as Href },
    { label: 'Mes certificats', href: '/certificates' as Href },
    { label: 'Notifications', href: '/notification-settings' as Href },
    { label: 'Sécurité du compte', href: '/account-security' as Href },
    { label: 'Utilisateurs bloqués', href: '/blocked-users' as Href },
    { label: 'Conditions d’utilisation', href: '/legal/conditions' as Href },
    { label: 'Confidentialité', href: '/legal/confidentialite' as Href },
  ];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 40 }}>
      <View style={{ alignItems: 'center', gap: 12, paddingVertical: 12 }}>
        <View
          style={{
            width: 82,
            height: 82,
            borderRadius: 41,
            backgroundColor: palette.yellow,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          {user?.avatarUrl ? <Image source={{ uri: user.avatarUrl }} contentFit="cover" style={{ width: '100%', height: '100%' }} /> : <Text style={{ color: palette.ink, fontSize: 30, fontWeight: '900' }}>{user?.name.charAt(0).toLocaleUpperCase('fr')}</Text>}
        </View>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Text selectable style={{ color: palette.ink, fontSize: 24, fontWeight: '900' }}>
            {user?.name}
          </Text>
          <Text selectable style={{ color: palette.muted, fontSize: 14 }}>
            {user?.email}
          </Text>
        </View>
        <View style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, backgroundColor: palette.greenSoft }}>
          <Text selectable style={{ color: palette.green, fontSize: 12, fontWeight: '900' }}>
            {user?.accountRole === 'admin' ? 'ADMINISTRATEUR' : user?.role === 'creator' ? 'CRÉATEUR' : 'APPRENANT'}
          </Text>
        </View>
      </View>

      <View style={{ gap: 14, padding: 17, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
        <AvatarField label="Photo de profil" value={avatarUrl} initial={user?.name.charAt(0).toLocaleUpperCase('fr') ?? 'K'} onChange={setAvatarUrl} />
        {[{ label: 'Nom complet', value: name, setter: setName, placeholder: 'Ton nom' }, { label: 'Téléphone', value: phone, setter: setPhone, placeholder: '+221…' }].map((field) => <View key={field.label} style={{ gap: 7 }}><Text selectable style={{ color: palette.ink, fontWeight: '800' }}>{field.label}</Text><TextInput accessibilityLabel={field.label} value={field.value} onChangeText={field.setter} placeholder={field.placeholder} placeholderTextColor="#8A958F" style={{ minHeight: 50, borderRadius: 16, borderWidth: 1, borderColor: palette.line, paddingHorizontal: 14, color: palette.ink }} /></View>)}
        <PrimaryButton label={isSaving ? 'Enregistrement…' : 'Enregistrer mes informations'} onPress={() => void saveProfile()} disabled={isSaving || name.trim().length < 2} />
        {message ? <Text selectable accessibilityRole="alert" style={{ color: message.includes('enregistré') ? palette.green : palette.danger, textAlign: 'center', fontWeight: '800' }}>{message}</Text> : null}
      </View>

      <View
        style={{
          borderRadius: 22,
          backgroundColor: palette.white,
          borderWidth: 1,
          borderColor: palette.line,
          overflow: 'hidden',
        }}>
        {menuItems.map((item, index) => (
          <Pressable
            key={item.label}
            onPress={() => item.href && router.push(item.href)}
            style={{
              minHeight: 56,
              paddingHorizontal: 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderTopWidth: index ? 1 : 0,
              borderTopColor: palette.line,
            }}>
            <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '700' }}>
              {item.label}
            </Text>
            <Text style={{ color: palette.muted }}>›</Text>
          </Pressable>
        ))}
      </View>

      {user?.accountRole === 'admin' ? (
        <Pressable accessibilityRole="button" onPress={() => void showAdmin()} style={{ minHeight: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.greenSoft }}>
          <Text style={{ color: palette.green, fontWeight: '900' }}>Ouvrir l’administration</Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={handleSignOut}
        style={{
          minHeight: 54,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#F8E5E2',
        }}>
        <Text style={{ color: palette.danger, fontWeight: '900' }}>Se déconnecter</Text>
      </Pressable>
      <Text selectable style={{ textAlign: 'center', color: palette.muted, fontSize: 12 }}>
        Session sécurisée · Kreya 1.0
      </Text>
    </ScrollView>
  );
}
