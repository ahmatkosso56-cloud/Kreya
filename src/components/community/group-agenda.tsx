import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { LiveRow } from '@/components/live-card';
import { LoadingView } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { useNow } from '@/hooks/use-now';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import type { LiveEvent } from '@/types/live';
import { liveApi } from '@/utils/live-api';

/** Lives de la communauté : à venir en premier, puis les 30 derniers jours. */
export function GroupAgenda({ groupId, isOwner }: { groupId: string; isOwner: boolean }) {
  const now = useNow();
  const [lives, setLives] = useState<LiveEvent[]>([]);
  const { isLoading, error } = useRemoteLoad(liveApi.enabled ? `group-lives.${groupId}` : null, () => liveApi.communityLives(groupId), setLives);
  const upcoming = lives.filter((live) => live.phase === 'upcoming' || live.phase === 'live');
  const past = lives.filter((live) => live.phase === 'ended').reverse();

  return (
    <View style={{ gap: 12 }}>
      {isOwner ? (
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/create-live', params: { communityId: groupId } } as unknown as Href)} style={{ padding: 16, borderRadius: 20, backgroundColor: palette.plum, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontSize: 24 }}>🎙️</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: palette.white, fontWeight: '900' }}>Programmer un live pour tes membres</Text>
            <Text style={{ color: palette.lilac, fontSize: 12 }}>Ils sont prévenus tout de suite, puis une heure avant.</Text>
          </View>
        </Pressable>
      ) : null}
      {isLoading && !lives.length ? <LoadingView /> : null}
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}
      {upcoming.map((live) => <LiveRow key={live.id} live={live} now={now} />)}
      {!isLoading && !upcoming.length ? (
        <View style={{ padding: 24, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, alignItems: 'center', gap: 6 }}>
          <Text style={{ fontSize: 30 }}>📅</Text>
          <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>Aucun live prévu</Text>
          <Text selectable style={{ color: palette.muted, textAlign: 'center' }}>{isOwner ? 'Un rendez-vous régulier fait vivre une communauté.' : 'Les prochains rendez-vous apparaîtront ici.'}</Text>
        </View>
      ) : null}
      {past.length ? <Text style={{ color: palette.ink, fontSize: 16, fontWeight: '900', marginTop: 6 }}>Récemment</Text> : null}
      {past.map((live) => <LiveRow key={live.id} live={live} now={now} />)}
    </View>
  );
}
