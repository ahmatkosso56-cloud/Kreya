import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';

import { LiveStatus } from '@/components/live-card';
import { ShareButton } from '@/components/share-button';
import { LoadingView, StateMessage } from '@/components/state-message';
import { Avatar } from '@/components/ui/avatar';
import { Pill } from '@/components/ui/pill';
import { palette, softShadow } from '@/constants/kreya-theme';
import { formatMoney } from '@/data/payment-countries';
import { useNow } from '@/hooks/use-now';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import type { CreatorLive } from '@/types/live';
import { confirmAction, showMessage } from '@/utils/confirm';
import { countdownLabel, durationLabel, whenLabel } from '@/utils/live-format';
import { liveApi } from '@/utils/live-api';

/** Tableau de bord d’un live pour son animateur. */
export default function CreatorLiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const now = useNow();
  const [live, setLive] = useState<CreatorLive | null>(null);
  const [replay, setReplay] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { isLoading, error: loadError, reload } = useRemoteLoad(id ? `creator-live.${id}` : null, () => liveApi.creator.get(id), setLive);

  if (!live && isLoading) return <LoadingView />;
  if (!live) return <StateMessage icon="🎙️" title="Live introuvable" message={loadError ?? undefined} actionLabel="Mes lives" onAction={() => router.replace('/creator-lives' as Href)} />;
  const current = live;
  const started = now >= new Date(current.startsAt).getTime();
  const editable = current.phase === 'upcoming' && current.status !== 'cancelled';

  async function copyRoom() {
    await Clipboard.setStringAsync(current.meetingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  function cancel() {
    confirmAction({
      title: 'Annuler ce live ?',
      message: current.registeredCount ? `${current.registeredCount} inscrit${current.registeredCount === 1 ? ' sera prévenu' : 's seront prévenus'}. Les places payées sont remboursées par l’équipe Kreya.` : 'Il disparaîtra de l’agenda.',
      confirmLabel: 'Annuler le live',
      onConfirm: () => {
        setError(null);
        void liveApi.creator.cancel(current.id)
          .then((result) => {
            reload();
            if (result.paidRegistrations) showMessage('Live annulé', `${result.paidRegistrations} place${result.paidRegistrations === 1 ? ' payée sera remboursée' : 's payées seront remboursées'} par l’équipe Kreya.`);
          })
          .catch((caught) => setError(caught instanceof Error ? caught.message : 'Annulation impossible.'));
      },
    });
  }

  async function saveReplay() {
    setError(null);
    try { setLive(await liveApi.creator.setReplay(current.id, replay.trim())); setReplay(''); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Replay impossible à enregistrer.'); }
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 48 }} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={reload} />}>
      <View style={{ padding: 20, gap: 12, borderRadius: 26, backgroundColor: current.phase === 'live' ? palette.live : palette.plum }}>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {current.status === 'draft' ? <Pill label="BROUILLON" tone="glass" /> : <LiveStatus live={current} now={now} />}
          {current.community ? <Pill label={current.community.name} tone="glass" /> : <Pill label="PUBLIC" tone="glass" />}
        </View>
        <Text selectable style={{ color: palette.white, fontSize: 24, lineHeight: 30, fontWeight: '900' }}>{current.title}</Text>
        <Text selectable style={{ color: 'rgba(255,255,255,0.85)', fontWeight: '700' }}>{whenLabel(current.startsAt, now)} · {durationLabel(current.durationMinutes)} · {current.price ? formatMoney(current.price, current.currency) : 'Gratuit'}</Text>
        {current.phase === 'upcoming' && current.status === 'published' ? <Text style={{ color: palette.yellow, fontWeight: '900' }}>Commence dans {countdownLabel(current.startsAt, now)}</Text> : null}
      </View>

      {current.status !== 'cancelled' && current.phase !== 'ended' ? (
        <View style={{ padding: 16, gap: 12, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow }}>
          <Text style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>Ta salle</Text>
          <Text selectable numberOfLines={1} style={{ color: palette.muted, fontSize: 12 }}>{current.meetingUrl}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable accessibilityRole="button" onPress={() => void Linking.openURL(current.meetingUrl)} style={{ flex: 1, minHeight: 48, borderRadius: 15, backgroundColor: current.joinUrl ? palette.live : palette.green, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: palette.white, fontWeight: '900' }}>{current.joinUrl ? '● Entrer en direct' : 'Tester ma salle'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => void copyRoom()} style={{ paddingHorizontal: 16, minHeight: 48, borderRadius: 15, borderWidth: 1, borderColor: palette.line, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: palette.green, fontWeight: '900' }}>{copied ? '✓ Copié' : 'Copier'}</Text>
            </Pressable>
          </View>
          {current.meeting === 'kreya' ? <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 17 }}>Salle Jitsi Meet : à la première ouverture, Jitsi peut te demander de te connecter (Google, GitHub…) pour devenir l’animateur.</Text> : null}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {current.status === 'published' ? <ShareButton title={current.title} path={`/live/${current.id}`} label="Partager le live" /> : null}
        {editable ? (
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/create-live', params: { id: current.id } } as unknown as Href)} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 99, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, justifyContent: 'center' }}>
            <Text style={{ color: palette.green, fontWeight: '900' }}>✎ {current.status === 'draft' ? 'Modifier et publier' : 'Modifier'}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/live/[id]', params: { id: current.id } } as unknown as Href)} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 99, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, justifyContent: 'center' }}>
          <Text style={{ color: palette.green, fontWeight: '900' }}>Voir la page publique</Text>
        </Pressable>
      </View>

      {started && current.status === 'published' ? (
        <View style={{ padding: 16, gap: 10, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
          <Text style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>Replay</Text>
          {current.hasReplay ? <Text style={{ color: palette.green, fontWeight: '800' }}>✓ Le replay est en ligne pour les inscrits.</Text> : <Text style={{ color: palette.muted, lineHeight: 20 }}>Enregistre ton live (Jitsi, Zoom, OBS…), mets la vidéo en ligne (YouTube non répertoriée, Drive…) puis colle le lien : les inscrits sont prévenus.</Text>}
          <TextInput accessibilityLabel="Lien du replay" value={replay} onChangeText={setReplay} autoCapitalize="none" keyboardType="url" placeholder="https://…" placeholderTextColor="#8A958F" style={{ minHeight: 48, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.line, color: palette.ink }} />
          <Pressable accessibilityRole="button" disabled={!replay.startsWith('https://')} onPress={() => void saveReplay()} style={{ minHeight: 46, borderRadius: 14, backgroundColor: replay.startsWith('https://') ? palette.green : '#A7B0AB', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: palette.white, fontWeight: '900' }}>{current.hasReplay ? 'Remplacer le replay' : 'Publier le replay'}</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={{ gap: 10 }}>
        <Text style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>Inscrits · {current.registeredCount}{current.capacity ? ` / ${current.capacity}` : ''}</Text>
        {current.attendees.length ? (
          <View style={{ borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, overflow: 'hidden' }}>
            {current.attendees.map((attendee, index) => (
              <View key={attendee.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderTopWidth: index ? 1 : 0, borderTopColor: palette.line }}>
                <Avatar name={attendee.name} size={34} />
                <Text selectable style={{ flex: 1, color: palette.ink, fontWeight: '800' }}>{attendee.name}</Text>
              </View>
            ))}
          </View>
        ) : <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Personne pour l’instant. Partage le lien du live dans ta communauté et sur WhatsApp.</Text>}
      </View>

      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800', textAlign: 'center' }}>{error}</Text> : null}
      {editable ? <Pressable accessibilityRole="button" onPress={cancel} style={{ padding: 12 }}><Text style={{ textAlign: 'center', color: palette.danger, fontWeight: '900' }}>Annuler ce live</Text></Pressable> : null}
    </ScrollView>
  );
}
