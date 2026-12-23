import { Link, Redirect, type Href } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { BrandMark } from '@/components/brand-mark';
import { LegalLinks } from '@/components/legal-links';
import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { useSession } from '@/providers/session-provider';
import { homeRoute } from '@/utils/home-route';

const promises = [
  { icon: '✦', title: 'Crée', detail: 'Produits et formations' },
  { icon: '↗', title: 'Vends', detail: 'Simplement, partout' },
  { icon: '☺', title: 'Rassemble', detail: 'Ta communauté' },
];

export default function OnboardingScreen() {
  const { user } = useSession();
  if (user) return <Redirect href={homeRoute(user)} />;
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ flexGrow: 1, padding: 24, paddingTop: 64, gap: 28 }}>
      <BrandMark />
      <View
        style={{
          minHeight: 260,
          overflow: 'hidden',
          borderRadius: 32,
          borderCurve: 'continuous',
          backgroundColor: palette.green,
          padding: 28,
          justifyContent: 'space-between',
        }}>
        <View
          style={{
            position: 'absolute',
            width: 180,
            height: 180,
            borderRadius: 90,
            backgroundColor: palette.mint,
            right: -42,
            top: -34,
            opacity: 0.35,
          }}
        />
        <View
          style={{
            alignSelf: 'flex-start',
            borderRadius: 99,
            backgroundColor: 'rgba(255,255,255,0.14)',
            paddingHorizontal: 14,
            paddingVertical: 8,
          }}>
          <Text selectable style={{ color: palette.white, fontWeight: '700', fontSize: 13 }}>
            TON BUSINESS, DANS TA POCHE
          </Text>
        </View>
        <View style={{ gap: 12 }}>
          <Text
            selectable
            style={{ color: palette.white, fontSize: 38, lineHeight: 42, fontWeight: '800' }}>
            Ton talent mérite son espace.
          </Text>
          <Text selectable style={{ color: '#DDEDE4', fontSize: 17, lineHeight: 25 }}>
            Crée, vends, forme et anime ta communauté depuis une seule application.
          </Text>
        </View>
      </View>

      <View style={{ gap: 12 }}>
        {promises.map((item) => (
          <View
            key={item.title}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 4 }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 15,
                borderCurve: 'continuous',
                backgroundColor: palette.peach,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text style={{ color: palette.coral, fontSize: 20, fontWeight: '800' }}>{item.icon}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text selectable style={{ color: palette.ink, fontWeight: '800', fontSize: 16 }}>
                {item.title}
              </Text>
              <Text selectable style={{ color: palette.muted, fontSize: 14 }}>
                {item.detail}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <View style={{ marginTop: 'auto', gap: 14, paddingBottom: 8 }}>
        <Link href="/choose-role" asChild>
          <PrimaryButton label="Commencer maintenant" />
        </Link>
        <Link href={'/login' as Href} asChild>
          <Pressable accessibilityRole="button" style={{ padding: 10 }}>
            <Text style={{ textAlign: 'center', color: palette.muted, fontWeight: '600' }}>
              J’ai déjà un compte
            </Text>
          </Pressable>
        </Link>
        <LegalLinks prefix="Consulte les" />
      </View>
    </ScrollView>
  );
}
