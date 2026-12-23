import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { useNotifications } from '@/hooks/use-notifications';
import { scheduleLocalReminder } from '@/utils/local-notifications';
import { showMessage } from '@/utils/confirm';

const delays = [
  { label: 'Dans 10 secondes', milliseconds: 10_000 },
  { label: 'Dans 1 heure', milliseconds: 60 * 60 * 1000 },
  { label: 'Demain', milliseconds: 24 * 60 * 60 * 1000 },
  { label: 'Dans 7 jours', milliseconds: 7 * 24 * 60 * 60 * 1000 },
];

export default function ScheduleReminderScreen() {
  const { addNotification } = useNotifications();
  const [title, setTitle] = useState('Continuer ma formation');
  const [body, setBody] = useState('Quelques minutes aujourd’hui suffisent pour avancer.');
  const [delay, setDelay] = useState(delays[2]);
  const [isSaving, setIsSaving] = useState(false);
  const [previewStartedAt] = useState(() => Date.now());

  async function scheduleReminder() {
    if (!title.trim() || !body.trim()) return;
    setIsSaving(true);
    const date = new Date(Date.now() + delay.milliseconds);

    try {
      const systemId = await scheduleLocalReminder({
        title: title.trim(),
        body: body.trim(),
        date,
        route: '/my-courses' as Href,
      });
      addNotification({
        title: title.trim(),
        body: body.trim(),
        category: 'reminder',
        route: '/my-courses' as Href,
        scheduledFor: date.toISOString(),
        systemId,
      });
      router.back();
    } catch {
      showMessage('Notifications désactivées', 'Autorise les notifications dans les réglages du téléphone pour programmer ce rappel.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 20 }}>
      <View style={{ gap: 8 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>Titre</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Mon rappel"
          placeholderTextColor={palette.muted}
          style={{ minHeight: 54, paddingHorizontal: 16, borderRadius: 17, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, color: palette.ink }}
        />
      </View>
      <View style={{ gap: 8 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>Message</Text>
        <TextInput
          value={body}
          onChangeText={setBody}
          multiline
          placeholder="Pourquoi veux-tu recevoir ce rappel ?"
          placeholderTextColor={palette.muted}
          style={{ minHeight: 110, padding: 16, borderRadius: 17, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, color: palette.ink, textAlignVertical: 'top' }}
        />
      </View>
      <View style={{ gap: 10 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>Quand ?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
          {delays.map((option) => {
            const selected = delay.label === option.label;
            return (
              <Pressable
                key={option.label}
                onPress={() => setDelay(option)}
                style={{ paddingHorizontal: 14, paddingVertical: 11, borderRadius: 99, backgroundColor: selected ? palette.green : palette.white, borderWidth: 1, borderColor: selected ? palette.green : palette.line }}>
                <Text selectable style={{ color: selected ? palette.white : palette.ink, fontSize: 13, fontWeight: '800' }}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={{ padding: 15, borderRadius: 18, backgroundColor: palette.blueSoft }}>
        <Text selectable style={{ color: palette.blue, fontSize: 13, fontWeight: '800' }}>
          Prévu le {new Date(previewStartedAt + delay.milliseconds).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' })}
        </Text>
      </View>
      <PrimaryButton label={isSaving ? 'Programmation…' : 'Programmer le rappel'} disabled={isSaving || !title.trim() || !body.trim()} onPress={() => void scheduleReminder()} />
    </ScrollView>
  );
}
