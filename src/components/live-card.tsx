import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Pill } from '@/components/ui/pill';
import { palette, softShadow } from '@/constants/kreya-theme';
import { formatMoney } from '@/data/payment-countries';
import type { LiveEvent } from '@/types/live';
import { countdownLabel, dateBlock, durationLabel, formatTime, whenLabel } from '@/utils/live-format';

export function LiveStatus({ live, now }: { live: LiveEvent; now: number }) {
  if (live.phase === 'live') return <Pill label="EN DIRECT" tone="live" dot />;
  if (live.phase === 'cancelled') return <Pill label="ANNULÉ" tone="coral" />;
  if (live.phase === 'ended') return <Pill label={live.hasReplay ? 'REPLAY DISPONIBLE' : 'TERMINÉ'} tone="neutral" />;
  if (live.isRegistered) return <Pill label="✓ INSCRIT" tone="green" />;
  const soon = new Date(live.startsAt).getTime() - now < 24 * 60 * 60 * 1000;
  return soon ? <Pill label={`DANS ${countdownLabel(live.startsAt, now).toLocaleUpperCase('fr')}`} tone="yellow" /> : null;
}

const priceLabel = (live: LiveEvent) => live.price ? formatMoney(live.price, live.currency) : 'Gratuit';

const open = (live: LiveEvent) => router.push({ pathname: '/live/[id]', params: { id: live.id } } as unknown as Href);

/** Ligne d’agenda : bloc date, titre, animateur, statut. */
export function LiveRow({ live, now }: { live: LiveEvent; now: number }) {
  const date = dateBlock(live.startsAt);
  const isLive = live.phase === 'live';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${live.title}, ${whenLabel(live.startsAt, now)}`} onPress={() => open(live)} style={({ pressed }) => ({ flexDirection: 'row', gap: 14, padding: 14, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: isLive ? palette.live : palette.line, boxShadow: softShadow, opacity: pressed ? 0.85 : live.phase === 'cancelled' ? 0.6 : 1 })}>
      <View style={{ width: 58, paddingVertical: 10, borderRadius: 16, backgroundColor: isLive ? palette.liveSoft : palette.sand, alignItems: 'center', gap: 1 }}>
        <Text style={{ color: isLive ? palette.live : palette.coral, fontSize: 11, fontWeight: '900' }}>{date.month}</Text>
        <Text style={{ color: palette.ink, fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{date.day}</Text>
        <Text style={{ color: palette.muted, fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{formatTime(live.startsAt)}</Text>
      </View>
      <View style={{ flex: 1, gap: 7 }}>
        <LiveStatus live={live} now={now} />
        <Text selectable numberOfLines={2} style={{ color: palette.ink, fontSize: 16, lineHeight: 21, fontWeight: '900' }}>{live.title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Avatar name={live.creatorName} size={22} />
          <Text numberOfLines={1} style={{ flex: 1, color: palette.muted, fontSize: 12, fontWeight: '700' }}>{live.creatorName}{live.community ? ` · ${live.community.name}` : ''}</Text>
        </View>
        <Text style={{ color: palette.muted, fontSize: 12 }}>{durationLabel(live.durationMinutes)} · <Text style={{ color: palette.green, fontWeight: '900' }}>{priceLabel(live)}</Text>{live.registeredCount ? ` · ${live.registeredCount} inscrit${live.registeredCount === 1 ? '' : 's'}` : ''}</Text>
      </View>
    </Pressable>
  );
}

/** Carte pour les carrousels de l’accueil. */
export function LiveTile({ live, now }: { live: LiveEvent; now: number }) {
  const isLive = live.phase === 'live';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${live.title}, ${whenLabel(live.startsAt, now)}`} onPress={() => open(live)} style={({ pressed }) => ({ width: 250, padding: 16, gap: 12, borderRadius: 24, backgroundColor: isLive ? palette.live : palette.plum, opacity: pressed ? 0.88 : 1, overflow: 'hidden' })}>
      <View style={{ position: 'absolute', width: 130, height: 130, borderRadius: 65, right: -40, top: -50, backgroundColor: 'rgba(255,255,255,0.1)' }} />
      {isLive ? <Pill label="EN DIRECT" tone="glass" dot /> : <Pill label={whenLabel(live.startsAt, now).toLocaleUpperCase('fr')} tone="glass" />}
      <Text numberOfLines={2} style={{ color: palette.white, fontSize: 17, lineHeight: 22, fontWeight: '900', minHeight: 44 }}>{live.title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Avatar name={live.creatorName} size={26} ring="rgba(255,255,255,0.5)" />
        <Text numberOfLines={1} style={{ flex: 1, color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '800' }}>{live.creatorName}</Text>
        <Text style={{ color: palette.yellow, fontSize: 12, fontWeight: '900' }}>{priceLabel(live)}</Text>
      </View>
    </Pressable>
  );
}
