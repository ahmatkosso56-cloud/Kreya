import { Pressable, Text } from 'react-native';

import { adminColors, adminRadius } from '@/components/admin/admin-theme';

export function AdminButton({ label, variant = 'secondary', disabled = false, compact = false, onPress }: { label: string; variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; disabled?: boolean; compact?: boolean; onPress: () => void }) {
  const bg = variant === 'primary'
    ? adminColors.primary
    : variant === 'danger'
      ? adminColors.dangerSoft
      : variant === 'ghost'
        ? 'transparent'
        : adminColors.white;
  const color = variant === 'primary'
    ? adminColors.white
    : variant === 'danger'
      ? adminColors.danger
      : adminColors.deep;
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={{ minHeight: compact ? 38 : 46, flexGrow: compact ? 0 : 1, flexBasis: compact ? 'auto' : 130, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: adminRadius.control, backgroundColor: bg, borderWidth: variant === 'primary' || variant === 'ghost' ? 0 : 1, borderColor: adminColors.border, opacity: disabled ? 0.4 : 1 }}>
      <Text style={{ color, textAlign: 'center', fontWeight: '900' }}>{label}</Text>
    </Pressable>
  );
}
