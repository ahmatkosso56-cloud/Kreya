import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { LiveStatus } from '@/components/live-card';
import { ShareButton } from '@/components/share-button';
import { LoadingView, StateMessage } from '@/components/state-message';
import { Avatar } from '@/components/ui/avatar';
import { palette, softShadow } from '@/constants/kreya-theme';
import { formatMoney } from '@/data/payment-countries';
import { useNow } from '@/hooks/use-now';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { LiveEvent } from '@/types/live';
import { addLiveToCalendar } from '@/utils/calendar';
import { setPendingRoute } from '@/utils/home-route';
import { countdownLabel, dateBlock, durationLabel, formatTime, whenLabel } from '@/utils/live-format';
import { liveApi } from '@/utils/live-api';

function ActionButton({ label, onPress, tone = 'coral', disabled }: { label: string; onPress: () => void; tone?: 'coral' | 'live' | 'green' | 'ghost'; disabled?: boolean }) {
  const colors = { coral: palette.coral, live: palette.live, green: palette.green, ghost: palette.white }[tone];
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => ({ minHeight: 56, paddingHorizontal: 18, borderRadius: 18, backgroundColor: disabled ? '#A7B0AB' : colors, borderWidth: tone === 'ghost' ? 1 : 0, borderColor: palette.line, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
      <Text style={{ color: tone === 'ghost' ? palette.ink : palette.white, fontSize: 16, fontWeight: '900' }}>{label}</Text>
    </Pressable>
  );
}

function Detail({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={{ flexBasis: '46%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
      <Text style={{ fontSize: 18 }}>{icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: palette.muted, fontSize: 11, fontWeight: '800' }}>{label}</Text>
        <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>{value}</Text>
      </View>
    </View>
  );
}

export default function LiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const now = useNow();
  const [loaded, setLive] = useState<LiveEvent | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { isLoading, error: loadError, reload } = useRemoteLoad(liveApi.enabled && id ? `live.${id}.${user?.id ?? 'guest'}` : null, () => liveApi.get(id), setLive);

  // Quand l’heure d’ouverture arrive, on redemande le lien de la salle au serveur.
  const roomShouldOpen = Boolean(loaded && !loaded.joinUrl && (loaded.isRegistered || loaded.isOwner) && loaded.phase !== 'ended' && loaded.phase !== 'cancelled' && now >= new Date(loaded.joinOpensAt).getTime());
  useEffect(() => { if (roomShouldOpen) reload(); }, [roomShouldOpen, reload]);

  if (!loaded && isLoading) return <LoadingView />;
  if (!loaded) return <StateMessage icon="🎙️" title="Live introuvable" message={loadError ?? 'Il a peut-être été retiré.'} actionLabel="Voir l’agenda" onAction={() => router.replace('/lives' as Href)} />;

  const live = loaded;
  const date = dateBlock(live.startsAt);
  const isFull = live.capacity !== null && live.registeredCount >= live.capacity && !live.isRegistered;
  const placesLeft = live.capacity === null ? null : Math.max(0, live.capacity - live.registeredCount);
  const isOver = live.phase === 'ended' || live.phase === 'cancelled';

  async function act(action: () => Promise<LiveEvent>) {
    setIsBusy(true); setError(null);
    try { setLive(await action()); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Action impossible.'); }
    finally { setIsBusy(false); }
  }

  function signIn() {
    setPendingRoute({ pathname: '/live/[id]', params: { id: live.id } } as unknown as Href);
    router.push('/login');
  }

  const openRoom = () => { if (live.joinUrl) void Linking.openURL(live.joinUrl); };
  const openReplay = () => { if (live.replayUrl) void Linking.openURL(live.replayUrl); };

  function primaryAction() {
    if (live.isOwner) {
      return (
        <View style={{ gap: 10 }}>
          {live.joinUrl ? <ActionButton tone="live" label="● Ouvrir ma salle" onPress={openRoom} /> : null}
          <ActionButton tone="green" label="Gérer ce live" onPress={() => router.push({ pathname: '/creator-live/[id]', params: { id: live.id } } as unknown as Href)} />
        </View>
      );
    }
    if (live.phase === 'cancelled') return <Text selectable style={{ color: palette.coral, fontWeight: '900', textAlign: 'center' }}>Ce live a été annulé par son animateur.</Text>;
    if (live.phase === 'ended') {
      if (live.replayUrl) return <ActionButton tone="green" label="▶ Regarder le replay" onPress={openReplay} />;
      return <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>{live.isRegistered ? 'Ce live est terminé. Si l’animateur publie le replay, tu seras prévenu.' : 'Ce live est terminé.'}</Text>;
    }
    if (!user) return <ActionButton label={live.price ? `Réserver ma place · ${formatMoney(live.price, live.currency)}` : 'Je m’inscris gratuitement'} onPress={signIn} />;
    if (live.isRegistered) {
      if (live.joinUrl) return <ActionButton tone="live" label="● Rejoindre le live" onPress={openRoom} />;
      return (
        <View style={{ padding: 16, gap: 4, borderRadius: 18, backgroundColor: palette.greenSoft, alignItems: 'center' }}>
          <Text style={{ color: palette.green, fontWeight: '900' }}>✓ Ta place est réservée</Text>
          <Text selectable style={{ color: palette.green, textAlign: 'center', lineHeight: 20 }}>La salle ouvre à {formatTime(live.joinOpensAt)}, 15 minutes avant le début. On te prévient une heure avant.</Text>
        </View>
      );
    }
    if (!live.isMember && live.community) {
      return (
        <View style={{ gap: 10 }}>
          <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>Ce live est réservé aux membres de « {live.community.name} ».</Text>
          <ActionButton tone="green" label="Rejoindre la communauté" onPress={() => router.push({ pathname: '/group/[id]', params: { id: live.community!.id } } as unknown as Href)} />
        </View>
      );
    }
    if (isFull) return <ActionButton label="Complet" onPress={() => undefined} disabled />;
    if (live.price) return <ActionButton label={`Réserver ma place · ${formatMoney(live.price, live.currency)}`} onPress={() => router.push({ pathname: '/checkout/[productId]', params: { productId: live.id, itemType: 'live' } } as unknown as Href)} />;
    return <ActionButton label={isBusy ? 'Inscription…' : 'Je m’inscris gratuitement'} disabled={isBusy} onPress={() => void act(() => liveApi.register(live.id))} />;
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 48 }}>
      <View style={{ padding: 22, gap: 16, borderRadius: 30, backgroundColor: live.phase === 'live' ? palette.live : palette.plum, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', width: 220, height: 220, borderRadius: 110, right: -70, top: -80, backgroundColor: 'rgba(255,255,255,0.09)' }} />
        <View style={{ position: 'absolute', width: 120, height: 120, borderRadius: 60, left: -40, bottom: -50, backgroundColor: 'rgba(255,255,255,0.07)' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 64, paddingVertical: 10, borderRadius: 18, backgroundColor: palette.white, alignItems: 'center' }}>
            <Text style={{ color: palette.coral, fontSize: 12, fontWeight: '900' }}>{date.month}</Text>
            <Text style={{ color: palette.ink, fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{date.day}</Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: palette.lilac, fontSize: 12, fontWeight: '900', letterSpacing: 1 }}>{live.community ? `LIVE · ${live.community.name.toLocaleUpperCase('fr')}` : 'LIVE'}</Text>
            <Text selectable style={{ color: palette.white, fontSize: 15, fontWeight: '800' }}>{whenLabel(live.startsAt, now)}</Text>
          </View>
        </View>
        <Text selectable style={{ color: palette.white, fontSize: 27, lineHeight: 33, fontWeight: '900' }}>{live.title}</Text>
        {live.phase === 'upcoming' ? (
          <View style={{ alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)' }}>
            <Text accessibilityLiveRegion="polite" style={{ color: palette.white, fontWeight: '900', fontVariant: ['tabular-nums'] }}>Commence dans {countdownLabel(live.startsAt, now)}</Text>
          </View>
        ) : <LiveStatus live={live} now={now} />}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow }}>
        <Avatar name={live.creatorName} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>Animé par</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>{live.creatorName}</Text>
        </View>
        {live.creatorSlug ? (
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: live.creatorSlug! } } as unknown as Href)} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99, backgroundColor: palette.greenSoft }}>
            <Text style={{ color: palette.green, fontWeight: '900', fontSize: 12 }}>Sa boutique</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={{ gap: 10 }}>
        {primaryAction()}
        {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Detail icon="🕒" label="Heure" value={`${formatTime(live.startsAt)} – ${formatTime(live.endsAt)}`} />
        <Detail icon="⏳" label="Durée" value={durationLabel(live.durationMinutes)} />
        <Detail icon="🎟️" label="Prix" value={live.price ? formatMoney(live.price, live.currency) : 'Gratuit'} />
        <Detail icon="👥" label={placesLeft === null ? 'Inscrits' : 'Places restantes'} value={placesLeft === null ? String(live.registeredCount) : `${placesLeft} sur ${live.capacity}`} />
      </View>

      <View style={{ gap: 8 }}>
        <Text style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>Au programme</Text>
        <Text selectable style={{ color: palette.muted, fontSize: 16, lineHeight: 25 }}>{live.description}</Text>
      </View>

      <View style={{ padding: 16, gap: 6, borderRadius: 20, backgroundColor: palette.sand }}>
        <Text style={{ color: palette.ink, fontWeight: '900' }}>Comment ça se passe ?</Text>
        <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>
          {live.meeting === 'kreya'
            ? 'Le live a lieu en visio dans le navigateur ou l’application Jitsi Meet, sans rien installer sur ordinateur. Le lien de la salle apparaît ici 15 minutes avant le début.'
            : 'L’animateur utilise sa propre salle de visio (Zoom, Google Meet…). Le lien apparaît ici 15 minutes avant le début, pour les inscrits.'}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
        <ShareButton title={live.title} path={`/live/${live.id}`} />
        {!isOver && Platform.OS === 'web' ? (
          <Pressable accessibilityRole="button" onPress={() => void addLiveToCalendar(live)} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 99, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, justifyContent: 'center' }}>
            <Text style={{ color: palette.green, fontWeight: '900' }}>📅 Ajouter à mon agenda</Text>
          </Pressable>
        ) : null}
      </View>

      {live.isRegistered && !live.price && live.phase === 'upcoming' ? (
        <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => void act(() => liveApi.unregister(live.id))} style={{ padding: 10 }}>
          <Text style={{ textAlign: 'center', color: palette.muted, fontWeight: '800' }}>Je ne pourrai pas venir · libérer ma place</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
