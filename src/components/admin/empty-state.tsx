import { Text, View } from 'react-native';

import { adminColors, adminRadius } from '@/components/admin/admin-theme';

export function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <View style={{ padding: 30, borderRadius: adminRadius.card, backgroundColor: adminColors.soft, borderWidth: 1, borderColor: adminColors.border, alignItems: 'center', gap: 8 }}>
      <Text selectable style={{ color: adminColors.text, fontSize: 18, fontWeight: '900', textAlign: 'center' }}>{title}</Text>
      <Text selectable style={{ color: adminColors.muted, textAlign: 'center', lineHeight: 20 }}>{message}</Text>
    </View>
  );
}
