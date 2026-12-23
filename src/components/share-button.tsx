import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import { shareLink } from '@/utils/share';

export function ShareButton({ title, path, label = 'Partager', tone = 'light' }: { title: string; path: string; label?: string; tone?: 'light' | 'dark' }) {
  const [copied, setCopied] = useState(false);
  const color = tone === 'dark' ? palette.white : palette.green;

  async function share() {
    const result = await shareLink(title, path).catch(() => 'cancelled' as const);
    if (result === 'copied') {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  }

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} : ${title}`} onPress={() => void share()} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 99, borderWidth: 1, borderColor: tone === 'dark' ? 'rgba(255,255,255,0.35)' : palette.line, backgroundColor: tone === 'dark' ? 'rgba(255,255,255,0.14)' : palette.white, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      <Text style={{ color, fontWeight: '900' }}>{copied ? '✓ Lien copié' : `↗ ${label}`}</Text>
    </Pressable>
  );
}
