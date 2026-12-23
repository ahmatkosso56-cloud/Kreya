import { Image } from 'expo-image';
import { Text, View } from 'react-native';

import { avatarColors, palette } from '@/constants/kreya-theme';

function colorFor(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return avatarColors[hash % avatarColors.length];
}

export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? '?').slice(0, 2);
  return letters.toLocaleUpperCase('fr');
}

/** Avatar rond : la photo si elle existe, sinon les initiales sur une couleur chaude propre à la personne. */
export function Avatar({ name, size = 40, uri, ring }: { name: string; size?: number; uri?: string | null; ring?: string }) {
  const color = colorFor(name);
  const border = ring ? { borderWidth: 2, borderColor: ring } : null;
  if (uri) return <Image source={{ uri }} accessibilityLabel={name} style={[{ width: size, height: size, borderRadius: size / 2 }, border]} contentFit="cover" />;
  return (
    <View accessible accessibilityLabel={name} style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color.background, alignItems: 'center', justifyContent: 'center' }, border]}>
      <Text style={{ color: color.text, fontSize: Math.round(size * 0.38), fontWeight: '900' }}>{size < 28 ? initialsOf(name).slice(0, 1) : initialsOf(name)}</Text>
    </View>
  );
}

/** Pile d’avatars qui se chevauchent, avec le nombre restant. */
export function AvatarStack({ names, total, size = 30, ring = palette.white }: { names: string[]; total?: number; size?: number; ring?: string }) {
  const shown = names.slice(0, 4);
  const rest = Math.max(0, (total ?? names.length) - shown.length);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {shown.map((name, index) => (
        <View key={`${name}-${index}`} style={{ marginLeft: index ? -size * 0.32 : 0 }}>
          <Avatar name={name} size={size} ring={ring} />
        </View>
      ))}
      {rest ? (
        <View style={{ marginLeft: shown.length ? -size * 0.32 : 0, minWidth: size, height: size, paddingHorizontal: 6, borderRadius: size / 2, borderWidth: 2, borderColor: ring, backgroundColor: palette.sand, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: palette.ink, fontSize: Math.round(size * 0.34), fontWeight: '900', fontVariant: ['tabular-nums'] }}>+{rest}</Text>
        </View>
      ) : null}
    </View>
  );
}
