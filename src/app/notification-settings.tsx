import { ScrollView, Switch, Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import { useNotifications } from '@/hooks/use-notifications';
import type { NotificationPreferences } from '@/types/notification';

const settings: { key: keyof NotificationPreferences; title: string; description: string }[] = [
  { key: 'courseReminders', title: 'Formations et leçons', description: 'Rappels de cours et progression.' },
  { key: 'communityActivity', title: 'Communautés', description: 'Nouvelles publications et réponses.' },
  { key: 'sales', title: 'Ventes et revenus', description: 'Confirmation immédiate de chaque vente.' },
  { key: 'productNews', title: 'Nouveautés Kreya', description: 'Fonctionnalités, conseils et annonces.' },
];

export default function NotificationSettingsScreen() {
  const { preferences, updatePreference } = useNotifications();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 18 }}>
      <View style={{ padding: 18, borderRadius: 22, backgroundColor: palette.greenSoft, gap: 6 }}>
        <Text selectable style={{ color: palette.green, fontSize: 18, fontWeight: '900' }}>Tu gardes le contrôle</Text>
        <Text selectable style={{ color: palette.muted, lineHeight: 20 }}>
          Choisis seulement les alertes utiles. Les rappels programmés restent gérés par ton téléphone.
        </Text>
      </View>

      <View style={{ borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, overflow: 'hidden' }}>
        {settings.map((setting, index) => (
          <View
            key={setting.key}
            style={{
              minHeight: 76,
              padding: 15,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              borderTopWidth: index ? 1 : 0,
              borderTopColor: palette.line,
            }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text selectable style={{ color: palette.ink, fontSize: 15, fontWeight: '800' }}>{setting.title}</Text>
              <Text selectable style={{ color: palette.muted, fontSize: 12 }}>{setting.description}</Text>
            </View>
            <Switch
              value={preferences[setting.key]}
              onValueChange={(value) => updatePreference(setting.key, value)}
              trackColor={{ false: palette.line, true: palette.mint }}
              thumbColor={preferences[setting.key] ? palette.green : palette.white}
            />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
