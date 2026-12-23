import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { LevelBadge } from '@/components/community/level-badge';
import { LoadingView } from '@/components/state-message';
import { Avatar } from '@/components/ui/avatar';
import { levelFor } from '@/constants/community-levels';
import { palette, softShadow } from '@/constants/kreya-theme';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import type { CommunityLeaderboard, LeaderboardEntry } from '@/types/community';
import { liveApi } from '@/utils/live-api';

const periods: { value: CommunityLeaderboard['period']; label: string }[] = [
  { value: '7d', label: '7 jours' },
  { value: '30d', label: '30 jours' },
  { value: 'all', label: 'Depuis le début' },
];
const medals = ['🥇', '🥈', '🥉'];

function Podium({ entries }: { entries: LeaderboardEntry[] }) {
  // Ordre visuel : 2e, 1er, 3e.
  const order = [entries[1], entries[0], entries[2]].filter(Boolean);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 10, paddingTop: 8 }}>
      {order.map((entry) => {
        const first = entry.rank === 1;
        return (
          <View key={entry.userId} style={{ flex: 1, maxWidth: 130, alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: first ? 28 : 22 }}>{medals[entry.rank - 1]}</Text>
            <View>
              <Avatar name={entry.name} size={first ? 68 : 54} ring={first ? palette.yellow : palette.white} />
              <View style={{ position: 'absolute', right: -2, bottom: -2 }}><LevelBadge level={entry.level} size={22} /></View>
            </View>
            <Text numberOfLines={1} style={{ color: palette.ink, fontWeight: '900', textAlign: 'center' }}>{entry.name}</Text>
            <View style={{ width: '100%', height: first ? 70 : 48, borderTopLeftRadius: 16, borderTopRightRadius: 16, backgroundColor: first ? palette.yellow : palette.sand, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: palette.ink, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{entry.points} pts</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Classement façon Skool : points de la période, niveau selon les points cumulés. */
export function GroupLeaderboard({ groupId, userId }: { groupId: string; userId?: string }) {
  const [period, setPeriod] = useState<CommunityLeaderboard['period']>('30d');
  const [board, setBoard] = useState<CommunityLeaderboard | null>(null);
  const { isLoading, error } = useRemoteLoad(liveApi.enabled ? `leaderboard.${groupId}.${period}` : null, () => liveApi.leaderboard(groupId, period), setBoard);
  const current = board?.period === period ? board : null;
  const me = current?.me;
  const myLevel = levelFor(me?.totalPoints ?? 0);
  const nextLevel = current?.levels.find((level) => level.level === myLevel.level + 1);
  const progress = nextLevel ? Math.min(1, ((me?.totalPoints ?? 0) - myLevel.minPoints) / (nextLevel.minPoints - myLevel.minPoints)) : 1;

  return (
    <View style={{ gap: 16 }}>
      {/* Un visiteur sans compte n’a pas de niveau : on lui montre seulement le classement. */}
      {userId ? <View style={{ padding: 18, gap: 10, borderRadius: 24, backgroundColor: palette.green }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View>
            <Avatar name={me?.name ?? 'Moi'} size={50} ring={palette.mint} />
            <View style={{ position: 'absolute', right: -3, bottom: -3 }}><LevelBadge level={myLevel.level} size={22} /></View>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: palette.mint, fontSize: 12, fontWeight: '900' }}>TON NIVEAU</Text>
            <Text style={{ color: palette.white, fontSize: 19, fontWeight: '900' }}>Niveau {myLevel.level} · {myLevel.name}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12 }}>{me?.rank ? `${me.rank}e sur la période` : 'Pas encore classé sur la période'} · {me?.totalPoints ?? 0} points au total</Text>
          </View>
        </View>
        <View style={{ height: 8, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(progress * 100)}%`, height: '100%', borderRadius: 99, backgroundColor: palette.yellow }} />
        </View>
        <Text style={{ color: palette.white, fontSize: 12, fontWeight: '800' }}>{nextLevel ? `Encore ${nextLevel.minPoints - (me?.totalPoints ?? 0)} points pour le niveau ${nextLevel.level} · ${nextLevel.name}` : 'Niveau maximum atteint 👑'}</Text>
      </View> : null}

      <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 4, borderRadius: 16, backgroundColor: palette.sand }}>
        {periods.map((item) => (
          <Pressable key={item.value} accessibilityRole="tab" accessibilityState={{ selected: period === item.value }} onPress={() => setPeriod(item.value)} style={{ flex: 1, paddingVertical: 10, borderRadius: 13, backgroundColor: period === item.value ? palette.white : 'transparent', alignItems: 'center' }}>
            <Text style={{ color: period === item.value ? palette.ink : palette.muted, fontSize: 13, fontWeight: '900' }}>{item.label}</Text>
          </Pressable>
        ))}
      </View>

      {isLoading && !current ? <LoadingView /> : null}
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}
      {current && current.entries.length ? <Podium entries={current.entries.slice(0, 3)} /> : null}
      {current && current.entries.length > 3 ? (
        <View style={{ borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, overflow: 'hidden', boxShadow: softShadow }}>
          {current.entries.slice(3).map((entry, index) => (
            <View key={entry.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderTopWidth: index ? 1 : 0, borderTopColor: palette.line, backgroundColor: entry.userId === userId ? palette.greenSoft : palette.white }}>
              <Text style={{ width: 26, color: palette.muted, fontWeight: '900', textAlign: 'center', fontVariant: ['tabular-nums'] }}>{entry.rank}</Text>
              <Avatar name={entry.name} size={34} />
              <Text numberOfLines={1} style={{ flex: 1, color: palette.ink, fontWeight: '800' }}>{entry.name}</Text>
              <LevelBadge level={entry.level} size={20} />
              <Text style={{ width: 62, textAlign: 'right', color: palette.green, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{entry.points} pts</Text>
            </View>
          ))}
        </View>
      ) : null}
      {current && !current.entries.length ? <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>Personne n’a encore de points sur cette période. Publie, commente ou encourage les autres pour ouvrir le classement.</Text> : null}

      <View style={{ padding: 16, gap: 10, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
        <Text style={{ color: palette.ink, fontWeight: '900' }}>Comment gagner des points</Text>
        <Text style={{ color: palette.muted, lineHeight: 20 }}>Publication : 2 points · Commentaire : 1 point · « J’aime » reçu d’un membre : 1 point.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {(current?.levels ?? []).map((level) => (
            <View key={level.level} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, backgroundColor: level.level === myLevel.level ? palette.greenSoft : palette.sand }}>
              <LevelBadge level={level.level} size={18} />
              <Text style={{ color: palette.ink, fontSize: 12, fontWeight: '800' }}>{level.name} · {level.minPoints}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}
