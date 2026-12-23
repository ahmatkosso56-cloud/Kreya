import { Pressable, Text, View } from 'react-native';

import { adminColors, adminRadius } from '@/components/admin/admin-theme';

export function AdminErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={{ padding: 16, borderRadius: adminRadius.control, backgroundColor: adminColors.dangerSoft, borderWidth: 1, borderColor: '#FECACA', gap: 10 }}>
      <Text selectable accessibilityRole="alert" style={{ color: adminColors.danger, textAlign: 'center', fontWeight: '900' }}>{message}</Text>
      <Pressable accessibilityRole="button" onPress={onRetry} style={{ alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: adminColors.white }}>
        <Text style={{ color: adminColors.deep, fontWeight: '900' }}>Réessayer</Text>
      </Pressable>
    </View>
  );
}
