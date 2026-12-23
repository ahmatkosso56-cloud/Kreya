import { Text, TextInput, View } from 'react-native';

import { adminColors, adminRadius } from '@/components/admin/admin-theme';

export function AdminTopbar({ title, search, onSearchChange }: { title: string; search?: string; onSearchChange?: (value: string) => void }) {
  const environment = process.env.EXPO_PUBLIC_KREYA_ENV ?? 'DEMO';
  return (
    <View style={{ borderRadius: adminRadius.card, backgroundColor: adminColors.white, borderWidth: 1, borderColor: adminColors.border, padding: 14, gap: 12, boxShadow: adminColors.subtleShadow }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <View style={{ gap: 2 }}>
          <Text selectable style={{ color: adminColors.text, fontSize: 22, fontWeight: '900' }}>{title}</Text>
          <Text selectable style={{ color: adminColors.muted, fontSize: 12 }}>Administration Kreya</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Text selectable style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, overflow: 'hidden', backgroundColor: environment === 'PROD' ? adminColors.successSoft : adminColors.warningSoft, color: environment === 'PROD' ? adminColors.success : '#92400E', fontSize: 11, fontWeight: '900' }}>{environment}</Text>
        </View>
      </View>
      {onSearchChange ? (
        <TextInput accessibilityLabel="Rechercher" value={search} onChangeText={onSearchChange} placeholder="Rechercher…" placeholderTextColor={adminColors.muted} style={{ minHeight: 46, borderRadius: adminRadius.control, borderWidth: 1, borderColor: adminColors.border, backgroundColor: adminColors.canvas, color: adminColors.text, paddingHorizontal: 14 }} />
      ) : null}
    </View>
  );
}
