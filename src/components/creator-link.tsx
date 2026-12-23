import { Link, type Href } from 'expo-router';
import { Text } from 'react-native';

import { palette } from '@/constants/kreya-theme';

/** Nom du créateur, cliquable quand sa boutique existe. */
export function CreatorLink({ name, slug, prefix }: { name: string; slug: string | null; prefix: string }) {
  const label = <Text style={{ color: slug ? palette.green : palette.muted, fontWeight: slug ? '800' : '400' }}>{name}{slug ? ' ›' : ''}</Text>;
  if (!slug) return <Text selectable style={{ color: palette.muted, fontSize: 15 }}>{prefix} {label}</Text>;
  return (
    <Link href={{ pathname: '/shop/[slug]', params: { slug } } as unknown as Href} style={{ color: palette.muted, fontSize: 15 }}>
      {prefix} {label}
    </Link>
  );
}
