import { Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View
        style={{
          width: compact ? 34 : 42,
          height: compact ? 34 : 42,
          borderRadius: compact ? 12 : 15,
          borderCurve: 'continuous',
          backgroundColor: palette.coral,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ rotate: '-5deg' }],
        }}>
        <Text style={{ color: palette.white, fontSize: compact ? 18 : 23, fontWeight: '900' }}>K</Text>
      </View>
      <Text selectable style={{ color: palette.ink, fontSize: compact ? 22 : 28, fontWeight: '900' }}>
        kreya
      </Text>
    </View>
  );
}
