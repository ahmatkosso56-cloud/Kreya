import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SectionHeading } from '@/components/section-heading';
import { palette } from '@/constants/kreya-theme';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import type { CreatorTrophy } from '@/types/creator-insights';
import { creatorInsightsApi } from '@/utils/creator-insights-api';

/** Paliers débloqués par l’activité du créateur, avec le prochain objectif mis en avant. */
export function CreatorTrophies({ userId, refreshKey }: { userId: string; refreshKey: number }) {
  const [trophies, setTrophies] = useState<CreatorTrophy[]>([]);
  const [showAll, setShowAll] = useState(false);
  useRemoteLoad(creatorInsightsApi.enabled ? `creator-trophies.${userId}.${refreshKey}` : null, () => creatorInsightsApi.trophies(), setTrophies);
  if (!trophies.length) return null;

  const achieved = trophies.filter((trophy) => trophy.achieved);
  const next = trophies.find((trophy) => !trophy.achieved);
  const shown = showAll ? trophies : trophies.slice(0, 6);

  return (
    <View style={{ gap: 12 }}>
      <SectionHeading title={`Trophées · ${achieved.length}/${trophies.length}`} />
      {next ? (
        <View style={{ padding: 16, gap: 10, borderRadius: 22, backgroundColor: '#332D58' }}>
          <Text selectable style={{ color: '#C8BFFF', fontSize: 12, fontWeight: '900' }}>PROCHAIN TROPHÉE</Text>
          <Text selectable style={{ color: palette.white, fontSize: 17, fontWeight: '900' }}>{next.icon} {next.title} — {next.description}</Text>
          <View style={{ height: 8, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
            <View style={{ width: `${Math.round((next.current / next.target) * 100)}%`, height: '100%', borderRadius: 99, backgroundColor: palette.yellow }} />
          </View>
          <Text selectable style={{ color: '#E5E0FF', fontSize: 12, fontWeight: '800' }}>{next.current}/{next.target}</Text>
        </View>
      ) : (
        <Text selectable style={{ color: palette.green, fontWeight: '900' }}>Tous les trophées sont débloqués. Bravo !</Text>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {shown.map((trophy) => (
          <View key={trophy.id} accessible accessibilityLabel={`${trophy.title} : ${trophy.achieved ? 'débloqué' : `${trophy.current} sur ${trophy.target}`}`} style={{ flexBasis: '30%', flexGrow: 1, minWidth: 96, padding: 12, gap: 6, borderRadius: 18, alignItems: 'center', backgroundColor: trophy.achieved ? palette.yellow : palette.white, borderWidth: 1, borderColor: trophy.achieved ? palette.yellow : palette.line, opacity: trophy.achieved ? 1 : 0.6 }}>
            <Text style={{ fontSize: 24, color: palette.green }}>{trophy.achieved ? trophy.icon : '🔒'}</Text>
            <Text selectable numberOfLines={2} style={{ color: palette.ink, fontSize: 12, fontWeight: '900', textAlign: 'center' }}>{trophy.title}</Text>
          </View>
        ))}
      </View>
      {trophies.length > 6 ? (
        <Pressable accessibilityRole="button" onPress={() => setShowAll((value) => !value)} style={{ padding: 8 }}>
          <Text style={{ textAlign: 'center', color: palette.blue, fontWeight: '900' }}>{showAll ? 'Voir moins' : `Voir les ${trophies.length} trophées`}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
