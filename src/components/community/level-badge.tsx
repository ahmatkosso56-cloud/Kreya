import { Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';

/** Pastille de niveau, posée sur l’avatar ou à côté du nom. */
export function LevelBadge({ level, size = 18 }: { level: number; size?: number }) {
  return (
    <View accessible accessibilityLabel={`Niveau ${level}`} style={{ minWidth: size, height: size, paddingHorizontal: 4, borderRadius: size / 2, backgroundColor: level >= 5 ? palette.yellow : palette.green, borderWidth: 2, borderColor: palette.white, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: level >= 5 ? palette.ink : palette.white, fontSize: size * 0.55, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{level}</Text>
    </View>
  );
}
