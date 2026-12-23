import { Link, type Href } from 'expo-router';
import { Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';

/** Liens vers les conditions et la politique de confidentialité. */
export function LegalLinks({ prefix }: { prefix?: string }) {
  const style = { color: palette.muted, fontSize: 12, lineHeight: 18, textDecorationLine: 'underline' } as const;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 4 }}>
      {prefix ? <Text selectable style={{ color: palette.muted, fontSize: 12, lineHeight: 18 }}>{prefix}</Text> : null}
      <Link href={'/legal/conditions' as Href}><Text style={style}>conditions d’utilisation</Text></Link>
      <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 18 }}>et la</Text>
      <Link href={'/legal/confidentialite' as Href}><Text style={style}>politique de confidentialité</Text></Link>
    </View>
  );
}
