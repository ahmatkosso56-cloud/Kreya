import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { LiveStatus } from '@/components/live-card';
import { LoadingView } from '@/components/state-message';
import { Pill } from '@/components/ui/pill';
import { palette, softShadow } from '@/constants/kreya-theme';
import { useNow } from '@/hooks/use-now';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { CreatorLive } from '@/types/live';
import { dateBlock, durationLabel, whenLabel } from '@/utils/live-format';
import { liveApi } from '@/utils/live-api';

export default function CreatorLivesScreen() {
  const { user } = useSession();
  const now = useNow();
  const [lives, setLives] = useState<CreatorLive[]>([]);
  const { isLoading, error, reload } = useRemoteLoad(liveApi.enabled && user ? `creator-lives.${user.id}` : null, () => liveApi.creator.list(), setLives);
  const upcoming = lives.filter((live) => live.phase === 'upcoming' || live.phase === 'live').reverse();
  const past = lives.filter((live) => live.phase === 'ended' || live.phase === 'cancelled');

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }} refreshControl={<RefreshControl refreshing={isLoading && lives.length > 0} onRefresh={reload} />}>
      <Pressable accessibilityRole="button" onPress={() => router.push('/create-live' as Href)} style={({ pressed }) => ({ padding: 20, gap: 6, borderRadius: 26, backgroundColor: palette.plum, opacity: pressed ? 0.9 : 1, overflow: 'hidden' })}>
        <View style={{ position: 'absolute', width: 140, height: 140, borderRadius: 70, right: -36, top: -44, backgroundColor: palette.live, opacity: 0.4 }} />
        <Text style={{ color: palette.lilac, fontSize: 12, fontWeight: '900', letterSpacing: 1 }}>NOUVEAU LIVE</Text>
        <Text style={{ color: palette.white, fontSize: 21, fontWeight: '900' }}>＋ Programmer un rendez-vous en direct</Text>
        <Text style={{ color: 'rgba(255,255,255,0.8)', lineHeight: 20 }}>Masterclass, coaching de groupe, questions-réponses… gratuit ou payant.</Text>
      </Pressable>
      {isLoading && !lives.length ? <LoadingView /> : null}
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}
      {[['À venir', upcoming], ['Passés', past]].map(([title, items]) => (items as CreatorLive[]).length ? (
        <View key={title as string} style={{ gap: 10 }}>
          <Text style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>{title as string}</Text>
          {(items as CreatorLive[]).map((live) => {
            const date = dateBlock(live.startsAt);
            return (
              <Pressable key={live.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/creator-live/[id]', params: { id: live.id } } as unknown as Href)} style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow }}>
                <View style={{ width: 52, paddingVertical: 8, borderRadius: 14, backgroundColor: palette.sand, alignItems: 'center' }}>
                  <Text style={{ color: palette.coral, fontSize: 11, fontWeight: '900' }}>{date.month}</Text>
                  <Text style={{ color: palette.ink, fontSize: 20, fontWeight: '900' }}>{date.day}</Text>
                </View>
                <View style={{ flex: 1, gap: 5 }}>
                  {live.status === 'draft' ? <Pill label="BROUILLON" /> : <LiveStatus live={live} now={now} />}
                  <Text numberOfLines={2} style={{ color: palette.ink, fontWeight: '900' }}>{live.title}</Text>
                  <Text style={{ color: palette.muted, fontSize: 12 }}>{whenLabel(live.startsAt, now)} · {durationLabel(live.durationMinutes)} · {live.registeredCount} inscrit{live.registeredCount === 1 ? '' : 's'}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null)}
      {!isLoading && !lives.length ? <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>Ton premier live apparaîtra dans l’agenda Kreya, ouvert à tous ou à ta communauté.</Text> : null}
    </ScrollView>
  );
}
