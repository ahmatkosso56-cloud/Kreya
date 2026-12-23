import { Link, Redirect, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { BrandMark } from '@/components/brand-mark';
import { LegalLinks } from '@/components/legal-links';
import { LiveTile } from '@/components/live-card';
import { AvatarStack } from '@/components/ui/avatar';
import { layout, palette, softShadow } from '@/constants/kreya-theme';
import { useNowOnce } from '@/hooks/use-now';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { LiveEvent } from '@/types/live';
import { homeRoute } from '@/utils/home-route';
import { liveApi } from '@/utils/live-api';

const pillars = [
  { icon: '#', title: 'Communautés', detail: 'Un espace à toi pour échanger, s’entraider et progresser, avec des niveaux qui récompensent les plus actifs.', background: palette.peach, accent: palette.coral, href: '/communities' },
  { icon: '▶', title: 'Formations', detail: 'Des cours vidéo en modules, une progression suivie et un certificat à la fin.', background: palette.greenSoft, accent: palette.green, href: '/marketplace?type=course' },
  { icon: '●', title: 'Lives', detail: 'Ateliers et masterclass en direct, gratuits ou payants, avec rappel et replay.', background: palette.liveSoft, accent: palette.live, href: '/lives' },
  { icon: '✦', title: 'Boutique', detail: 'Ebooks, modèles et ressources numériques livrés dès le paiement.', background: palette.blueSoft, accent: palette.blue, href: '/marketplace?type=product' },
] as const;

const steps = [
  { title: 'Ouvre ton espace', detail: 'Inscription gratuite, en deux minutes.' },
  { title: 'Partage ton savoir', detail: 'Publie une formation, un ebook ou programme un live.' },
  { title: 'Rassemble et gagne', detail: 'Tes clients paient en ligne, tu retires tes gains.' },
];

export default function OnboardingScreen() {
  const { user } = useSession();
  const now = useNowOnce();
  const [lives, setLives] = useState<LiveEvent[]>([]);
  useRemoteLoad(!user && liveApi.enabled ? 'home.lives' : null, () => liveApi.list('upcoming'), setLives);
  if (user) return <Redirect href={homeRoute(user)} />;
  const hosts = [...new Set(lives.map((live) => live.creatorName))];

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ paddingTop: 56, paddingBottom: 40, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: layout.maxWidth, gap: 32 }}>
        <View style={{ paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <BrandMark compact />
          <Link href={'/login' as Href} asChild>
            <Pressable accessibilityRole="button" style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 99, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white }}>
              <Text style={{ color: palette.ink, fontWeight: '800' }}>Se connecter</Text>
            </Pressable>
          </Link>
        </View>

        <View style={{ marginHorizontal: 22, borderRadius: 34, borderCurve: 'continuous', backgroundColor: palette.green, padding: 26, gap: 22, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', width: 230, height: 230, borderRadius: 115, right: -70, top: -80, backgroundColor: palette.mint, opacity: 0.3 }} />
          <View style={{ position: 'absolute', width: 120, height: 120, borderRadius: 60, right: 40, bottom: -60, backgroundColor: palette.yellow, opacity: 0.25 }} />
          <View style={{ alignSelf: 'flex-start', borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 14, paddingVertical: 8 }}>
            <Text style={{ color: palette.white, fontWeight: '800', fontSize: 12, letterSpacing: 0.6 }}>APPRENDRE · TRANSMETTRE · SE RASSEMBLER</Text>
          </View>
          <View style={{ gap: 12 }}>
            <Text selectable style={{ color: palette.white, fontSize: 38, lineHeight: 43, fontWeight: '900' }}>Ton savoir mérite{'\n'}sa communauté.</Text>
            <Text selectable style={{ color: '#DDEDE4', fontSize: 17, lineHeight: 25, maxWidth: 480 }}>Formations, lives, communautés et boutique réunis dans une seule application, pensée pour les créateurs africains.</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Link href="/choose-role" asChild>
              <Pressable accessibilityRole="button" style={{ paddingHorizontal: 22, minHeight: 52, borderRadius: 18, backgroundColor: palette.coral, justifyContent: 'center' }}>
                <Text style={{ color: palette.white, fontSize: 16, fontWeight: '900' }}>Commencer gratuitement</Text>
              </Pressable>
            </Link>
            <Link href="/marketplace" asChild>
              <Pressable accessibilityRole="button" style={{ paddingHorizontal: 20, minHeight: 52, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)', justifyContent: 'center' }}>
                <Text style={{ color: palette.white, fontSize: 16, fontWeight: '800' }}>Explorer sans compte</Text>
              </Pressable>
            </Link>
          </View>
        </View>

        <View style={{ paddingHorizontal: 22, gap: 14 }}>
          <Text selectable style={{ color: palette.ink, fontSize: 24, lineHeight: 30, fontWeight: '900' }}>Tout ce qu’il faut pour vivre de ce que tu sais</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {pillars.map((item) => (
              <Link key={item.title} href={item.href as Href} asChild>
                <Pressable accessibilityRole="button" style={{ flexGrow: 1, flexBasis: 160, padding: 18, gap: 10, borderRadius: 24, borderCurve: 'continuous', backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow }}>
                  <View style={{ width: 46, height: 46, borderRadius: 16, borderCurve: 'continuous', backgroundColor: item.background, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: item.accent, fontSize: 20, fontWeight: '900' }}>{item.icon}</Text>
                  </View>
                  <Text style={{ color: palette.ink, fontSize: 17, fontWeight: '900' }}>{item.title}</Text>
                  <Text selectable style={{ color: palette.muted, fontSize: 14, lineHeight: 20 }}>{item.detail}</Text>
                </Pressable>
              </Link>
            ))}
          </View>
        </View>

        {lives.length ? (
          <View style={{ gap: 14 }}>
            <View style={{ paddingHorizontal: 22, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flex: 1, gap: 6 }}>
                <Text selectable style={{ color: palette.ink, fontSize: 22, fontWeight: '900' }}>Prochains lives</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <AvatarStack names={hosts} size={24} />
                  <Text style={{ color: palette.muted, fontSize: 13, fontWeight: '700' }}>Rejoins-les en direct</Text>
                </View>
              </View>
              <Link href={"/lives" as Href} asChild><Pressable style={{ padding: 6 }}><Text style={{ color: palette.green, fontWeight: '900' }}>Tout l’agenda →</Text></Pressable></Link>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 22, gap: 12 }}>
              {lives.slice(0, 6).map((live) => <LiveTile key={live.id} live={live} now={now} />)}
            </ScrollView>
          </View>
        ) : null}

        <View style={{ marginHorizontal: 22, padding: 22, gap: 18, borderRadius: 28, borderCurve: 'continuous', backgroundColor: palette.sand }}>
          <Text selectable style={{ color: palette.ink, fontSize: 20, fontWeight: '900' }}>Comment ça marche</Text>
          {steps.map((step, index) => (
            <View key={step.title} style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: palette.ink, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: palette.white, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{index + 1}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>{step.title}</Text>
                <Text selectable style={{ color: palette.muted, lineHeight: 20 }}>{step.detail}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={{ marginHorizontal: 22, padding: 24, gap: 14, borderRadius: 28, borderCurve: 'continuous', backgroundColor: palette.plum, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', width: 160, height: 160, borderRadius: 80, right: -50, bottom: -70, backgroundColor: palette.lilac, opacity: 0.25 }} />
          <Text style={{ color: palette.lilac, fontSize: 12, fontWeight: '900', letterSpacing: 0.6 }}>POUR LES CRÉATEURS</Text>
          <Text selectable style={{ color: palette.white, fontSize: 24, lineHeight: 30, fontWeight: '900' }}>Tu gardes 88 % de chaque vente.</Text>
          <Text selectable style={{ color: 'rgba(255,255,255,0.8)', lineHeight: 21 }}>Pas d’abonnement : Kreya prend 12 % seulement quand tu vends. Paiement par carte ou mobile money selon le pays, retraits vers ton compte.</Text>
          <Link href="/choose-role" asChild>
            <Pressable accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingHorizontal: 20, minHeight: 48, borderRadius: 16, backgroundColor: palette.white, justifyContent: 'center' }}>
              <Text style={{ color: palette.plum, fontWeight: '900' }}>Ouvrir mon espace créateur</Text>
            </Pressable>
          </Link>
        </View>

        <View style={{ paddingHorizontal: 22, gap: 10 }}>
          <Link href={'/login' as Href} asChild>
            <Pressable accessibilityRole="button" style={{ padding: 10 }}>
              <Text style={{ textAlign: 'center', color: palette.muted, fontWeight: '700' }}>J’ai déjà un compte</Text>
            </Pressable>
          </Link>
          <LegalLinks prefix="Consulte les" />
        </View>
      </View>
    </ScrollView>
  );
}
