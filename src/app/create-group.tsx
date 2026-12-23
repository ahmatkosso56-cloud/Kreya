import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { PLATFORM_COMMISSION_RATE } from '@/constants/commission';
import { useCommunities } from '@/hooks/use-communities';
import { GroupVisibility } from '@/types/community';

const visibilityOptions: { value: GroupVisibility; label: string; detail: string; disabled?: boolean }[] = [
  { value: 'public', label: 'Public', detail: 'Visible et accessible à tous' },
  { value: 'private', label: 'Privé', detail: 'Tu acceptes chaque demande d’adhésion' },
  { value: 'premium', label: 'Premium', detail: 'Les membres paient une fois pour un accès à vie' },
];

export default function CreateGroupScreen() {
  const { createGroup } = useCommunities();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<GroupVisibility>('public');
  const [price, setPrice] = useState('5000');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const priceValue = Number(price.replace(/\s/g, ''));
  const priceValid = visibility !== 'premium' || (Number.isInteger(priceValue) && priceValue >= 500 && priceValue <= 5_000_000);
  const canSave = name.trim().length >= 3 && description.trim().length >= 10 && priceValid;

  async function save() {
    setIsSaving(true);
    setError(null);
    try {
      const group = await createGroup(name.trim(), description.trim(), visibility, visibility === 'premium' ? priceValue : 0);
      if (group) router.replace({ pathname: '/group/[id]', params: { id: group.id } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Création impossible.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 42 }}>
      <View style={{ gap: 7 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 29, fontWeight: '900' }}>Crée ton cercle</Text>
        <Text selectable style={{ color: palette.muted, lineHeight: 22 }}>Un espace clair, avec une promesse précise, attire les bons membres.</Text>
      </View>
      <TextInput
        accessibilityLabel="Nom du groupe"
        value={name}
        onChangeText={setName}
        placeholder="Ex. Les créateurs ambitieux"
        placeholderTextColor="#8A958F"
        style={{ minHeight: 54, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, color: palette.ink, paddingHorizontal: 16 }}
      />
      <TextInput
        accessibilityLabel="Description du groupe"
        value={description}
        onChangeText={setDescription}
        placeholder="Pourquoi rejoindre ce groupe ?"
        placeholderTextColor="#8A958F"
        multiline
        textAlignVertical="top"
        style={{ minHeight: 120, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, color: palette.ink, padding: 16 }}
      />
      <View style={{ gap: 10 }}>
        {visibilityOptions.map((option) => {
          const selected = visibility === option.value;
          return (
            <Pressable
              key={option.value}
              disabled={option.disabled}
              accessibilityState={{ selected, disabled: option.disabled }}
              onPress={() => setVisibility(option.value)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 15, borderRadius: 18, borderWidth: 1, borderColor: selected ? palette.green : palette.line, backgroundColor: selected ? palette.greenSoft : palette.white, opacity: option.disabled ? 0.55 : 1 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: selected ? palette.green : palette.line, alignItems: 'center', justifyContent: 'center' }}>
                {selected ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: palette.green }} /> : null}
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>{option.label}</Text>
                <Text selectable style={{ color: palette.muted, fontSize: 12 }}>{option.detail}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {visibility === 'premium' ? (
        <View style={{ padding: 16, gap: 10, borderRadius: 20, backgroundColor: '#F7EEF6', borderWidth: 1, borderColor: '#E7D2E4' }}>
          <Text style={{ color: '#8C4B84', fontSize: 12, fontWeight: '900' }}>PRIX DE L’ACCÈS</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <TextInput accessibilityLabel="Prix de l’accès en FCFA" value={price} onChangeText={setPrice} keyboardType="numeric" maxLength={9}
              style={{ flex: 1, minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: priceValid ? palette.line : palette.danger, backgroundColor: palette.white, color: palette.ink, paddingHorizontal: 15, fontSize: 18, fontWeight: '900' }} />
            <Text style={{ color: palette.ink, fontWeight: '900' }}>FCFA</Text>
          </View>
          <Text selectable style={{ color: palette.muted, fontSize: 12, lineHeight: 18 }}>
            {priceValid
              ? `Chaque membre paie une fois et garde l’accès. Tu reçois ${Math.round(priceValue * (1 - PLATFORM_COMMISSION_RATE)).toLocaleString('fr-FR')} FCFA par membre, après la commission Kreya de ${Math.round(PLATFORM_COMMISSION_RATE * 100)} %.`
              : 'Le prix va de 500 à 5 000 000 FCFA.'}
          </Text>
        </View>
      ) : null}
      <PrimaryButton label={isSaving ? 'Création…' : 'Créer le groupe'} onPress={() => void save()} disabled={!canSave || isSaving} />
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}
    </ScrollView>
  );
}
