import { Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';

const tones = {
  neutral: { background: palette.sand, text: palette.ink },
  green: { background: palette.greenSoft, text: palette.green },
  coral: { background: palette.peach, text: palette.coral },
  blue: { background: palette.blueSoft, text: palette.blue },
  yellow: { background: '#FBF0D2', text: '#7A5A0C' },
  live: { background: palette.live, text: palette.white },
  glass: { background: 'rgba(255,255,255,0.16)', text: palette.white },
} as const;

export type PillTone = keyof typeof tones;

export function Pill({ label, tone = 'neutral', dot }: { label: string; tone?: PillTone; dot?: boolean }) {
  const color = tones[tone];
  return (
    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, backgroundColor: color.background }}>
      {dot ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color.text }} /> : null}
      <Text style={{ color: color.text, fontSize: 11, fontWeight: '900', letterSpacing: 0.3 }}>{label}</Text>
    </View>
  );
}
