import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { LiveRow } from '@/components/live-card';
import { LoadingView } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { useNow } from '@/hooks/use-now';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { LiveEvent } from '@/types/live';
import { dayLabel } from '@/utils/live-format';
import { liveApi } from '@/utils/live-api';

type Tab = 'upcoming' | 'registered';

/** Agenda des lives : ouvert à tous, avec les inscriptions de la personne connectée. */
export default function LivesScreen() {
  const { user } = useSession();
  const now = useNow();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'registered' ? 'registered' : 'upcoming');
  const [lives, setLives] = useState<LiveEvent[]>([]);
  const scope = user ? tab : 'upcoming';
  const { isLoading, error, reload } = useRemoteLoad(liveApi.enabled ? `lives.${scope}.${user?.id ?? 'guest'}` : null, () => liveApi.list(scope), setLives);

  const onAir = lives.filter((live) => live.phase === 'live');
  const later = lives.filter((live) => live.phase !== 'live');
  const groups = later.reduce<{ label: string; lives: LiveEvent[] }[]>((result, live) => {
    const label = dayLabel(live.startsAt, now);
    const last = result[result.length - 1];
    if (last?.label === label) last.lives.push(live); else result.push({ label, lives: [live] });
    return result;
  }, []);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 48 }} refreshControl={<RefreshControl refreshing={isLoading && lives.length > 0} onRefresh={reload} />}>
      <View style={{ padding: 22, gap: 10, borderRadius: 28, backgroundColor: palette.plum, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', width: 170, height: 170, borderRadius: 85, right: -50, top: -60, backgroundColor: palette.live, opacity: 0.35 }} />
        <View style={{ position: 'absolute', width: 90, height: 90, borderRadius: 45, right: 40, bottom: -40, backgroundColor: palette.lilac, opacity: 0.25 }} />
        <Text style={{ color: palette.lilac, fontSize: 12, fontWeight: '900', letterSpacing: 1 }}>KREYA LIVE</Text>
        <Text selectable style={{ color: palette.white, fontSize: 26, lineHeight: 31, fontWeight: '900' }}>Apprends en direct, pose tes questions.</Text>
        <Text selectable style={{ color: 'rgba(255,255,255,0.8)', lineHeight: 21 }}>Ateliers, masterclass et sessions de questions-réponses avec les créateurs.</Text>
      </View>

      {user ? (
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 4, borderRadius: 16, backgroundColor: palette.sand }}>
          {([['upcoming', 'À venir'], ['registered', 'Mes inscriptions']] as const).map(([value, label]) => (
            <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => setTab(value)} style={{ flex: 1, paddingVertical: 11, borderRadius: 13, backgroundColor: tab === value ? palette.white : 'transparent', alignItems: 'center' }}>
              <Text style={{ color: tab === value ? palette.ink : palette.muted, fontWeight: '900' }}>{label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {isLoading && !lives.length ? <LoadingView /> : null}
      {error && !lives.length ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800', textAlign: 'center' }}>{error}</Text> : null}

      {onAir.length ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: palette.live }} />
            <Text style={{ color: palette.live, fontSize: 14, fontWeight: '900' }}>En ce moment</Text>
          </View>
          {onAir.map((live) => <LiveRow key={live.id} live={live} now={now} />)}
        </View>
      ) : null}

      {groups.map((group) => (
        <View key={group.label} style={{ gap: 10 }}>
          <Text style={{ color: palette.ink, fontSize: 17, fontWeight: '900' }}>{group.label}</Text>
          {group.lives.map((live) => <LiveRow key={live.id} live={live} now={now} />)}
        </View>
      ))}

      {!isLoading && !error && !lives.length ? (
        <View style={{ padding: 28, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, alignItems: 'center', gap: 10 }}>
          <Text style={{ fontSize: 38 }}>🎙️</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900', textAlign: 'center' }}>{scope === 'registered' ? 'Tu n’es inscrit à aucun live' : 'Aucun live programmé pour l’instant'}</Text>
          <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>{scope === 'registered' ? 'Parcours l’agenda et réserve ta place : on te rappelle une heure avant.' : 'Reviens bientôt : les créateurs annoncent leurs prochains rendez-vous ici.'}</Text>
          {scope === 'registered' ? <Pressable accessibilityRole="button" onPress={() => setTab('upcoming')} style={{ paddingHorizontal: 18, paddingVertical: 11, borderRadius: 99, backgroundColor: palette.green }}><Text style={{ color: palette.white, fontWeight: '900' }}>Voir l’agenda</Text></Pressable> : null}
          {user?.role === 'creator' ? <Pressable accessibilityRole="button" onPress={() => router.push('/create-live' as Href)} style={{ paddingHorizontal: 18, paddingVertical: 11, borderRadius: 99, backgroundColor: palette.coral }}><Text style={{ color: palette.white, fontWeight: '900' }}>Programmer un live</Text></Pressable> : null}
        </View>
      ) : null}
    </ScrollView>
  );
}
