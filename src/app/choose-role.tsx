import { Link, type Href } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';

const roles = [
  {
    title: 'Je veux apprendre',
    subtitle: 'Découvrir des ressources, formations et communautés.',
    icon: '◎',
    href: { pathname: '/register', params: { role: 'client' } } as unknown as Href,
    color: palette.blue,
    surface: palette.blueSoft,
  },
  {
    title: 'Je veux créer',
    subtitle: 'Vendre mon savoir et développer mon activité.',
    icon: '✦',
    href: { pathname: '/register', params: { role: 'creator' } } as unknown as Href,
    color: palette.coral,
    surface: palette.peach,
  },
];

export default function ChooseRoleScreen() {
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 24, gap: 24 }}>
      <View style={{ gap: 8 }}>
        <Text selectable style={{ fontSize: 32, lineHeight: 38, fontWeight: '800', color: palette.ink }}>
          Comment veux-tu utiliser Kreya ?
        </Text>
        <Text selectable style={{ fontSize: 16, lineHeight: 24, color: palette.muted }}>
          Tu pourras changer d’espace à tout moment.
        </Text>
      </View>

      <View style={{ gap: 16 }}>
        {roles.map((role) => (
          <Link href={role.href} asChild key={role.title}>
            <Pressable
              accessibilityRole="button"
              style={{
                backgroundColor: palette.white,
                borderRadius: 28,
                borderCurve: 'continuous',
                borderWidth: 1,
                borderColor: palette.line,
                padding: 22,
                gap: 30,
                boxShadow: '0 8px 24px rgba(28, 45, 38, 0.06)',
              }}>
              <View
                style={{
                  width: 58,
                  height: 58,
                  borderRadius: 19,
                  borderCurve: 'continuous',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: role.surface,
                }}>
                <Text style={{ color: role.color, fontSize: 26, fontWeight: '800' }}>{role.icon}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
                <View style={{ flex: 1, gap: 8 }}>
                  <Text selectable style={{ color: palette.ink, fontSize: 22, fontWeight: '800' }}>
                    {role.title}
                  </Text>
                  <Text selectable style={{ color: palette.muted, fontSize: 15, lineHeight: 22 }}>
                    {role.subtitle}
                  </Text>
                </View>
                <Text style={{ color: role.color, fontSize: 24 }}>→</Text>
              </View>
            </Pressable>
          </Link>
        ))}
      </View>

      <View style={{ padding: 18, borderRadius: 20, backgroundColor: palette.sand }}>
        <Text selectable style={{ color: palette.ink, fontSize: 14, lineHeight: 21 }}>
          Astuce : un créateur peut aussi acheter et suivre les formations d’autres créateurs.
        </Text>
      </View>
    </ScrollView>
  );
}
