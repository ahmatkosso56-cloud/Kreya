import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ProgressBar } from '@/components/learning-cards';
import { palette, softShadow } from '@/constants/kreya-theme';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useStoredState } from '@/hooks/use-stored-state';
import type { CreatorOnboarding, OnboardingStepId } from '@/types/creator-insights';
import { creatorInsightsApi } from '@/utils/creator-insights-api';
import { shareLink } from '@/utils/share';

const steps: Record<OnboardingStepId, { icon: string; title: string; detail: string; action: string; href?: Href }> = {
  profile: { icon: '👋🏾', title: 'Présente-toi', detail: 'Une bio de quelques lignes sur ta boutique rassure les acheteurs.', action: 'Écrire ma bio', href: '/creator-shop' },
  content: { icon: '📦', title: 'Publie ton premier contenu', detail: 'Un guide, un modèle ou une formation : commence petit, améliore ensuite.', action: 'Créer un produit', href: '/create-product' },
  community: { icon: '💬', title: 'Ouvre ta communauté', detail: 'Rassemble tes clients pour échanger, gratuitement ou en premium.', action: 'Créer ma communauté', href: '/create-group' },
  live: { icon: '🎥', title: 'Programme un live', detail: 'Un atelier gratuit en direct est le meilleur moyen de te faire connaître.', action: 'Programmer un live', href: '/create-live' },
  sale: { icon: '🎉', title: 'Trouve ton premier client', detail: 'Partage le lien de ta boutique sur WhatsApp, Instagram ou TikTok.', action: 'Partager ma boutique' },
};

/** Guide des premiers pas sur le tableau de bord, jusqu’à la première vente. */
export function CreatorOnboardingCard({ userId, refreshKey }: { userId: string; refreshKey: number }) {
  const [data, setData] = useState<CreatorOnboarding | null>(null);
  const [hidden, setHidden] = useStoredState(`kreya.onboarding-hidden.${userId}`, false);
  const [shared, setShared] = useState(false);
  const { reload } = useRemoteLoad(creatorInsightsApi.enabled ? `creator-onboarding.${userId}.${refreshKey}` : null, () => creatorInsightsApi.onboarding(), setData);
  // Au retour d’une étape (produit créé, live programmé…), le guide se met à jour.
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  if (!data || hidden) return null;

  const done = data.steps.filter((step) => step.done).length;
  if (done === data.steps.length) return null;
  const next = data.steps.find((step) => !step.done);
  const percent = Math.round((done / data.steps.length) * 100);

  async function act(id: OnboardingStepId) {
    const step = steps[id];
    if (step.href) { router.push(step.href); return; }
    if (!data?.shopSlug) { router.push('/creator-shop'); return; }
    const result = await shareLink('Ma boutique sur Kreya', `/shop/${data.shopSlug}`).catch(() => 'cancelled' as const);
    if (result !== 'cancelled') setShared(true);
  }

  return (
    <View style={{ padding: 18, gap: 14, borderRadius: 26, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: palette.coral, fontSize: 12, fontWeight: '900' }}>TES PREMIERS PAS · {done}/{data.steps.length}</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 19, lineHeight: 25, fontWeight: '900' }}>{done ? 'Tu avances bien, continue !' : 'Lance ta boutique en 5 étapes'}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Masquer le guide" hitSlop={10} onPress={() => setHidden(true)}>
          <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>Masquer</Text>
        </Pressable>
      </View>
      <ProgressBar percent={percent} color={palette.coral} />
      <View style={{ gap: 8 }}>
        {data.steps.map((step) => {
          const info = steps[step.id];
          const isNext = step.id === next?.id;
          return (
            <View key={step.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: isNext ? 14 : 10, borderRadius: 18, backgroundColor: isNext ? palette.peach : 'transparent' }}>
              <View style={{ width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: step.done ? palette.greenSoft : isNext ? palette.white : palette.sand }}>
                <Text style={{ fontSize: step.done ? 16 : 18, color: palette.green, fontWeight: '900' }}>{step.done ? '✓' : info.icon}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: step.done ? palette.muted : palette.ink, fontWeight: '900', textDecorationLine: step.done ? 'line-through' : 'none' }}>{info.title}</Text>
                {isNext ? <Text selectable style={{ color: palette.muted, fontSize: 13, lineHeight: 19 }}>{step.id === 'sale' && shared ? 'Lien partagé ! Ta première vente arrive souvent après quelques partages.' : info.detail}</Text> : null}
              </View>
              {isNext ? (
                <Pressable accessibilityRole="button" onPress={() => void act(step.id)} style={({ pressed }) => ({ paddingHorizontal: 13, paddingVertical: 9, borderRadius: 99, backgroundColor: pressed ? '#D9573E' : palette.coral })}>
                  <Text style={{ color: palette.white, fontSize: 12, fontWeight: '900' }}>{info.action}</Text>
                </Pressable>
              ) : !step.done ? (
                <Pressable accessibilityRole="button" accessibilityLabel={info.action} hitSlop={8} onPress={() => void act(step.id)}>
                  <Text style={{ color: palette.muted, fontSize: 18, fontWeight: '900' }}>›</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}
