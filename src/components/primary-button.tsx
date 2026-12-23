import { Pressable, Text } from 'react-native';

import { palette } from '@/constants/kreya-theme';

type PrimaryButtonProps = {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
};

export function PrimaryButton({ label, onPress, disabled = false }: PrimaryButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 56,
        borderRadius: 18,
        borderCurve: 'continuous',
        backgroundColor: disabled ? '#A7B0AB' : palette.coral,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
        opacity: pressed ? 0.82 : 1,
      })}>
      <Text style={{ color: palette.white, fontSize: 16, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}
