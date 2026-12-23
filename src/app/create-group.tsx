import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { useCommunities } from '@/hooks/use-communities';
import { GroupVisibility } from '@/types/community';

const visibilityOptions: { value: GroupVisibility; label: string; detail: string; disabled?: boolean }[] = [
  { value: 'public', label: 'Public', detail: 'Visible et accessible à tous' },
  { value: 'private', label: 'Privé', detail: 'Tu acceptes chaque demande d’adhésion' },
  { value: 'premium', label: 'Premium', detail: 'Bientôt : abonnement payant', disabled: true },
];

export default function CreateGroupScreen() {
  const { createGroup } = useCommunities();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<GroupVisibility>('public');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSave = name.trim().length >= 3 && description.trim().length >= 10;

  async function save() {
    setIsSaving(true);
    setError(null);
    try {
      const group = await createGroup(name.trim(), description.trim(), visibility);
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
      <PrimaryButton label={isSaving ? 'Création…' : 'Créer le groupe'} onPress={() => void save()} disabled={!canSave || isSaving} />
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}
    </ScrollView>
  );
}
