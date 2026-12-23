import { View } from 'react-native';

import { adminColors, adminRadius } from '@/components/admin/admin-theme';

export function AdminSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <View style={{ gap: 12 }}>
      {Array.from({ length: rows }).map((_, index) => (
        <View key={index} style={{ height: index === 0 ? 120 : 86, borderRadius: adminRadius.card, backgroundColor: adminColors.white, borderWidth: 1, borderColor: adminColors.border, padding: 18, gap: 12 }}>
          <View style={{ width: '42%', height: 14, borderRadius: 999, backgroundColor: adminColors.soft }} />
          <View style={{ width: '68%', height: 20, borderRadius: 999, backgroundColor: '#EFE9FB' }} />
          <View style={{ width: '28%', height: 12, borderRadius: 999, backgroundColor: adminColors.soft }} />
        </View>
      ))}
    </View>
  );
}
