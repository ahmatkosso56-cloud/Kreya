import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { AiDescriptionButton } from '@/components/ai-description-button';
import { PrimaryButton } from '@/components/primary-button';
import { LoadingView } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { useCommunities } from '@/hooks/use-communities';
import { useNowOnce } from '@/hooks/use-now';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { CreatorLive, LiveMeeting } from '@/types/live';
import { durationLabel } from '@/utils/live-format';
import { liveApi } from '@/utils/live-api';

const times = ['08:00', '10:00', '12:00', '15:00', '18:00', '19:00', '20:00', '21:00'];
const durations = [30, 45, 60, 90, 120, 180];
const input = { minHeight: 52, paddingHorizontal: 15, borderRadius: 16, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, color: palette.ink, fontSize: 15 } as const;

function Chip({ label, selected, onPress, sub }: { label: string; selected: boolean; onPress: () => void; sub?: string }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress} style={{ minWidth: 64, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, borderWidth: 1, borderColor: selected ? palette.green : palette.line, backgroundColor: selected ? palette.green : palette.white, alignItems: 'center' }}>
      {sub ? <Text style={{ color: selected ? palette.mint : palette.muted, fontSize: 11, fontWeight: '800' }}>{sub}</Text> : null}
      <Text style={{ color: selected ? palette.white : palette.ink, fontWeight: '900' }}>{label}</Text>
    </Pressable>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: palette.ink, fontSize: 15, fontWeight: '900' }}>{label}</Text>
      {hint ? <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 17, marginTop: -4 }}>{hint}</Text> : null}
      {children}
    </View>
  );
}

const pad = (value: number) => String(value).padStart(2, '0');
const dayKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Création et modification d’un live. `?id=` modifie, `?communityId=` présélectionne une communauté. */
export default function CreateLiveScreen() {
  const params = useLocalSearchParams<{ id?: string; communityId?: string }>();
  const [existing, setExisting] = useState<CreatorLive | null>(null);
  const { isLoading } = useRemoteLoad(params.id ? `creator-live-edit.${params.id}` : null, () => liveApi.creator.get(params.id!), setExisting);
  if (params.id && !existing) return isLoading ? <LoadingView /> : <Text selectable style={{ padding: 24, color: palette.danger }}>Live introuvable.</Text>;
  return <LiveForm key={existing?.id ?? 'new'} existing={existing} presetCommunityId={params.communityId} />;
}

function LiveForm({ existing, presetCommunityId }: { existing: CreatorLive | null; presetCommunityId?: string }) {
  const { user } = useSession();
  const now = useNowOnce();
  const { groups } = useCommunities();
  const myGroups = groups.filter((group) => group.ownerId === user?.id);
  const start = existing ? new Date(existing.startsAt) : null;
  const days = Array.from({ length: 21 }, (_, index) => new Date(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate() + index));

  const [title, setTitle] = useState(existing?.title ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [day, setDay] = useState(start ? dayKey(start) : dayKey(days[1]));
  const [time, setTime] = useState(start ? `${pad(start.getHours())}:${pad(start.getMinutes())}` : '19:00');
  const [duration, setDuration] = useState(existing?.durationMinutes ?? 60);
  const [isPaid, setIsPaid] = useState(Boolean(existing?.price));
  const [price, setPrice] = useState(existing?.price ? String(existing.price) : '');
  const [communityId, setCommunityId] = useState<string | null>(existing ? existing.community?.id ?? null : presetCommunityId ?? null);
  const [capacity, setCapacity] = useState(existing?.capacity ? String(existing.capacity) : '');
  const [meeting, setMeeting] = useState<LiveMeeting>(existing?.meeting ?? 'kreya');
  const [meetingUrl, setMeetingUrl] = useState(existing?.meeting === 'external' ? existing.meetingUrl : '');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [year, month, date] = day.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  const startsAt = /^\d{1,2}:\d{2}$/.test(time) && hours < 24 && minutes < 60 ? new Date(year, month - 1, date, hours, minutes) : null;
  const isValid = title.trim().length >= 3 && description.trim().length >= 10 && startsAt !== null && (!isPaid || Number(price) > 0) && (meeting === 'kreya' || meetingUrl.startsWith('https://'));

  async function save(publish: boolean) {
    if (!startsAt) return;
    setIsSaving(true); setError(null);
    const body = {
      title: title.trim(), description: description.trim(), startsAt: startsAt.toISOString(), durationMinutes: duration,
      price: isPaid ? Math.round(Number(price)) : 0, communityId, capacity: capacity.trim() ? Number(capacity) : null,
      meeting, meetingUrl: meeting === 'external' ? meetingUrl.trim() : undefined, publish,
    };
    try {
      const saved = existing ? await liveApi.creator.update(existing.id, body) : await liveApi.creator.create(body);
      router.replace({ pathname: '/creator-live/[id]', params: { id: saved.id } } as unknown as Href);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Enregistrement impossible.');
      setIsSaving(false);
    }
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 48 }}>
      <Field label="Titre du live">
        <TextInput accessibilityLabel="Titre du live" value={title} onChangeText={setTitle} placeholder="Ex. Masterclass : vendre sur WhatsApp" placeholderTextColor="#8A958F" style={input} />
      </Field>
      <Field label="Au programme" hint="Ce que les participants vont apprendre ou obtenir.">
        <TextInput accessibilityLabel="Description du live" value={description} onChangeText={setDescription} multiline textAlignVertical="top" placeholder="Ex. 45 minutes de méthode, puis vos questions en direct." placeholderTextColor="#8A958F" style={[input, { minHeight: 110, paddingTop: 14 }]} />
        <AiDescriptionButton title={title} draft={description} kind="live" onResult={setDescription} />
      </Field>

      <Field label="Date">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {days.map((value, index) => {
            const key = dayKey(value);
            const sub = index === 0 ? 'Auj.' : index === 1 ? 'Demain' : value.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
            return <Chip key={key} sub={sub} label={value.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace('.', '')} selected={day === key} onPress={() => setDay(key)} />;
          })}
        </ScrollView>
      </Field>
      <Field label="Heure de début" hint="Heure de ton téléphone. Les participants la voient à leur propre heure.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {times.map((value) => <Chip key={value} label={value} selected={time === value} onPress={() => setTime(value)} />)}
          <TextInput accessibilityLabel="Autre heure, format HH:MM" value={times.includes(time) ? '' : time} onChangeText={setTime} placeholder="Autre : 17:30" placeholderTextColor="#8A958F" style={[input, { minHeight: 44, width: 130 }]} />
        </View>
      </Field>
      <Field label="Durée">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {durations.map((value) => <Chip key={value} label={durationLabel(value)} selected={duration === value} onPress={() => setDuration(value)} />)}
        </View>
      </Field>

      <Field label="Accès">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: palette.greenSoft }}>
          <Text style={{ fontSize: 18 }}>🎁</Text>
          <Text style={{ flex: 1, color: palette.green, fontWeight: '800', lineHeight: 20 }}>{isPaid ? 'Place payante : les participants réservent en ligne.' : 'Ce live est gratuit pour les participants.'}</Text>
        </View>
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: isPaid }} onPress={() => setIsPaid(!isPaid)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
          <View style={{ width: 46, height: 28, borderRadius: 14, padding: 3, backgroundColor: isPaid ? palette.coral : palette.line, alignItems: isPaid ? 'flex-end' : 'flex-start' }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: palette.white }} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: palette.ink, fontWeight: '800' }}>Option : faire payer la place</Text>
            <Text style={{ color: palette.muted, fontSize: 12 }}>Pour une masterclass ou un atelier premium.</Text>
          </View>
        </Pressable>
        {isPaid ? <TextInput accessibilityLabel="Prix de la place en FCFA" value={price} onChangeText={(value) => setPrice(value.replace(/\D/g, ''))} keyboardType="numeric" placeholder="Prix de la place, ex. 5000" placeholderTextColor="#8A958F" style={input} /> : null}
        {isPaid ? <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 17 }}>Kreya garde 12 %. Ta part est disponible 3 jours après la fin du live.</Text> : null}
      </Field>

      <Field label="Qui peut participer ?" hint={myGroups.length ? 'Un live de communauté n’est visible et ouvert qu’à ses membres, qui sont prévenus.' : undefined}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="Tout le monde" selected={communityId === null} onPress={() => setCommunityId(null)} />
          {myGroups.map((group) => <Chip key={group.id} label={group.name} sub="Membres de" selected={communityId === group.id} onPress={() => setCommunityId(group.id)} />)}
        </View>
      </Field>
      <Field label="Nombre de places" hint="Laisse vide pour un nombre illimité.">
        <TextInput accessibilityLabel="Nombre de places" value={capacity} onChangeText={(value) => setCapacity(value.replace(/\D/g, ''))} keyboardType="numeric" placeholder="Illimité" placeholderTextColor="#8A958F" style={[input, { width: 160 }]} />
      </Field>

      <Field label="Salle de visio">
        <Pressable accessibilityRole="radio" accessibilityState={{ checked: meeting === 'kreya' }} onPress={() => setMeeting('kreya')} style={{ padding: 14, gap: 4, borderRadius: 18, borderWidth: 2, borderColor: meeting === 'kreya' ? palette.green : palette.line, backgroundColor: palette.white }}>
          <Text style={{ color: palette.ink, fontWeight: '900' }}>{meeting === 'kreya' ? '◉' : '○'}  Salle Kreya, gratuite</Text>
          <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 17 }}>Kreya crée une salle Jitsi Meet privée. Rien à configurer : tu y entres depuis ce live.</Text>
        </Pressable>
        <Pressable accessibilityRole="radio" accessibilityState={{ checked: meeting === 'external' }} onPress={() => setMeeting('external')} style={{ padding: 14, gap: 4, borderRadius: 18, borderWidth: 2, borderColor: meeting === 'external' ? palette.green : palette.line, backgroundColor: palette.white }}>
          <Text style={{ color: palette.ink, fontWeight: '900' }}>{meeting === 'external' ? '◉' : '○'}  Mon lien Zoom, Google Meet…</Text>
          <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 17 }}>Le lien n’est montré qu’aux inscrits, 15 minutes avant le début.</Text>
        </Pressable>
        {meeting === 'external' ? <TextInput accessibilityLabel="Lien de la réunion" value={meetingUrl} onChangeText={setMeetingUrl} autoCapitalize="none" keyboardType="url" placeholder="https://zoom.us/j/…" placeholderTextColor="#8A958F" style={input} /> : null}
      </Field>

      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800', textAlign: 'center' }}>{error}</Text> : null}
      <View style={{ gap: 8 }}>
        <PrimaryButton label={isSaving ? 'Enregistrement…' : existing ? (existing.status === 'draft' ? 'Publier le live' : 'Enregistrer les modifications') : 'Programmer le live'} disabled={!isValid || isSaving} onPress={() => void save(true)} />
        {!existing || existing.status === 'draft' ? (
          <Pressable accessibilityRole="button" disabled={!isValid || isSaving} onPress={() => void save(false)} style={{ padding: 12 }}>
            <Text style={{ textAlign: 'center', color: isValid ? palette.green : palette.muted, fontWeight: '900' }}>Enregistrer en brouillon</Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}
