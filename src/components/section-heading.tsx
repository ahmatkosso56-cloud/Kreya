import { Link, type Href } from 'expo-router';
import { Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';

export function SectionHeading({ title, action, href }: { title: string; action?: string; href?: Href }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <Text selectable style={{ flex: 1, color: palette.ink, fontSize: 21, fontWeight: '800' }}>
        {title}
      </Text>
      {action && href ? <Link href={href} style={{ color: palette.coral, fontSize: 13, fontWeight: '800', padding: 6 }}>{action}</Link> : null}
    </View>
  );
}
