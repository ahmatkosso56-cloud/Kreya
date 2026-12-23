import { Text, View } from 'react-native';

import { adminColors } from '@/components/admin/admin-theme';

export function AdminSectionHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, alignItems: 'flex-end' }}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text selectable style={{ color: adminColors.text, fontSize: 20, fontWeight: '900' }}>{title}</Text>
        {subtitle ? <Text selectable style={{ color: adminColors.muted, lineHeight: 20 }}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}
