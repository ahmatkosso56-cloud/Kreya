import { Link, router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { useCourses } from '@/hooks/use-courses';
import { generateAiContent } from '@/utils/ai-generator';

export default function CreateCourseScreen() {
  const { createCourse } = useCourses('teaching');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSave = title.trim().length >= 3 && description.trim().length >= 10 && /^\d+$/.test(price.trim());

  async function save() {
    setIsSaving(true);
    setError(null);
    try {
      const course = await createCourse(title.trim(), description.trim(), Number(price));
      router.replace({ pathname: '/course-builder/[id]', params: { id: course.id } });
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
      contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 40 }}>
      <View style={{ gap: 7 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 29, fontWeight: '900' }}>Crée une formation utile</Text>
        <Text selectable style={{ color: palette.muted, fontSize: 15, lineHeight: 22 }}>
          Commence par sa promesse. Tu ajouteras ensuite les modules, leçons et vidéos.
        </Text>
      </View>
      {[
        { label: 'Titre', value: title, setter: setTitle, placeholder: 'Ex. Vendre sur WhatsApp en 7 jours' },
        { label: 'Description', value: description, setter: setDescription, placeholder: 'Le résultat concret pour tes apprenants…' },
        { label: 'Prix en FCFA (0 = gratuite)', value: price, setter: setPrice, placeholder: 'Ex. 25000' },
      ].map((field, index) => (
        <View key={field.label} style={{ gap: 8 }}>
          <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>{field.label}</Text>
          <TextInput
            accessibilityLabel={field.label}
            value={field.value}
            onChangeText={field.setter}
            placeholder={field.placeholder}
            placeholderTextColor="#8A958F"
            keyboardType={index === 2 ? 'numeric' : 'default'}
            multiline={index === 1}
            textAlignVertical={index === 1 ? 'top' : 'center'}
            style={{
              minHeight: index === 1 ? 120 : 54,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: palette.line,
              backgroundColor: palette.white,
              color: palette.ink,
              padding: 16,
              fontSize: 15,
            }}
          />
        </View>
      ))}
      <View style={{ gap: 10 }}>
        <Pressable
          onPress={() => title.trim() && setDescription(generateAiContent('description', title, 'warm'))}
          style={{ minHeight: 48, borderRadius: 16, backgroundColor: '#EEEAFB', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#584AB7', fontWeight: '900' }}>✦ Générer la description</Text>
        </Pressable>
        <Link href={{ pathname: '/ai-assistant', params: { task: 'course-plan', brief: title } } as unknown as Href} asChild>
          <Pressable style={{ minHeight: 48, borderRadius: 16, backgroundColor: palette.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: palette.green, fontWeight: '900' }}>Créer le plan complet avec l’assistant</Text>
          </Pressable>
        </Link>
      </View>
      <PrimaryButton label={isSaving ? 'Création…' : 'Créer et ajouter les modules'} onPress={() => void save()} disabled={!canSave || isSaving} />
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}
    </ScrollView>
  );
}
