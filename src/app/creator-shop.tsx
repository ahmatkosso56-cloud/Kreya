import { Link, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { AvatarField } from '@/components/avatar-field';
import { PrimaryButton } from '@/components/primary-button';
import { ShareButton } from '@/components/share-button';
import { palette } from '@/constants/kreya-theme';
import type { CreatorShopProfile } from '@/types/creator-shop';
import { creatorShopApi } from '@/utils/creator-shop-api';

export default function CreatorShopScreen() {
  const [profile, setProfile] = useState<CreatorShopProfile | null>(null);
  const [slug, setSlug] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [whatsappUrl, setWhatsappUrl] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void creatorShopApi.getMine().then((item) => {
      setProfile(item); setSlug(item.slug); setBio(item.bio); setAvatarUrl(item.avatarUrl ?? '');
      setWebsiteUrl(item.websiteUrl ?? ''); setInstagramUrl(item.instagramUrl ?? ''); setWhatsappUrl(item.whatsappUrl ?? '');
    }).catch((error) => setMessage(error instanceof Error ? error.message : 'Boutique indisponible.'));
  }, []);

  async function save() {
    setIsSaving(true); setMessage(null);
    try {
      const updated = await creatorShopApi.update({ slug: slug.trim(), bio: bio.trim(), avatarUrl: avatarUrl.trim() || null, websiteUrl: websiteUrl.trim() || null, instagramUrl: instagramUrl.trim() || null, whatsappUrl: whatsappUrl.trim() || null });
      setProfile(updated); setMessage('Boutique enregistrée.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Enregistrement impossible.'); }
    finally { setIsSaving(false); }
  }

  const fields = [
    { label: 'Lien public', value: slug, setter: setSlug, placeholder: 'mon-nom' },
    { label: 'Bio', value: bio, setter: setBio, placeholder: 'Présente ton expertise et la transformation proposée.', multiline: true },
    { label: 'Site web', value: websiteUrl, setter: setWebsiteUrl, placeholder: 'https://…' },
    { label: 'Instagram', value: instagramUrl, setter: setInstagramUrl, placeholder: 'https://instagram.com/…' },
    { label: 'WhatsApp', value: whatsappUrl, setter: setWhatsappUrl, placeholder: 'https://wa.me/…' },
  ];

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 42 }}>
      <View style={{ gap: 6 }}><Text selectable style={{ color: palette.ink, fontSize: 28, fontWeight: '900' }}>Ma boutique publique</Text><Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Personnalise la page que tes clients pourront partager.</Text></View>
      <AvatarField label="Photo ou logo" value={avatarUrl} initial={(profile?.name ?? 'K').charAt(0)} onChange={setAvatarUrl} />
      {fields.map((field) => <View key={field.label} style={{ gap: 8 }}><Text selectable style={{ color: palette.ink, fontWeight: '800' }}>{field.label}</Text><TextInput accessibilityLabel={field.label} value={field.value} onChangeText={field.setter} placeholder={field.placeholder} placeholderTextColor="#8A958F" multiline={field.multiline} textAlignVertical={field.multiline ? 'top' : 'center'} style={{ minHeight: field.multiline ? 110 : 54, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, color: palette.ink, padding: 16 }} /></View>)}
      <PrimaryButton label={isSaving ? 'Enregistrement…' : 'Enregistrer la boutique'} onPress={() => void save()} disabled={isSaving || slug.trim().length < 3} />
      {message ? <Text selectable accessibilityRole="alert" style={{ color: message.includes('enregistrée') ? palette.green : palette.danger, textAlign: 'center', fontWeight: '800' }}>{message}</Text> : null}
      {profile ? <Link href={{ pathname: '/shop/[slug]', params: { slug: profile.slug } } as unknown as Href} asChild><Pressable style={{ minHeight: 52, borderRadius: 17, backgroundColor: palette.greenSoft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: palette.green, fontWeight: '900' }}>Voir ma boutique publique</Text></Pressable></Link> : null}
      {profile ? <ShareButton title={`${profile.name} sur Kreya`} path={`/shop/${profile.slug}`} label="Partager ma boutique" /> : null}
    </ScrollView>
  );
}
