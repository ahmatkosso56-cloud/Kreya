import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { useCourses } from '@/hooks/use-courses';
import { useCreatorProducts } from '@/hooks/use-creator-products';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import { promoApi, type PromoCode, type PromoContentType } from '@/utils/promo-api';

const percents = [10, 20, 30, 50];
const durations: { label: string; days: number | null }[] = [
  { label: 'Sans fin', days: null },
  { label: '7 jours', days: 7 },
  { label: '30 jours', days: 30 },
];
const inputStyle = { minHeight: 52, paddingHorizontal: 15, borderRadius: 16, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, color: palette.ink } as const;

const statusLabels: Record<PromoCode['status'], string> = { active: 'Actif', disabled: 'Désactivé', expired: 'Expiré', exhausted: 'Épuisé' };

type Scope = { type: PromoContentType; id: string; title: string } | null;

export default function CreatorPromoCodesScreen() {
  const { user } = useSession();
  const [codes, setCodes] = useState<PromoCode[]>([]);
  const { isLoading, error: loadError, reload } = useRemoteLoad(promoApi.enabled && user ? `promo-codes.${user.id}` : null, () => promoApi.list(), setCodes);
  const { products } = useCreatorProducts();
  const { courses } = useCourses('teaching');
  const paidContent = [
    ...products.filter((item) => item.status === 'published' && item.price > 0).map((item) => ({ type: 'product' as const, id: item.id, title: item.title })),
    ...courses.filter((item) => item.status === 'published' && item.price > 0).map((item) => ({ type: 'course' as const, id: item.id, title: item.title })),
  ];

  const [code, setCode] = useState('');
  const [percent, setPercent] = useState('20');
  const [scope, setScope] = useState<Scope>(null);
  const [maxUses, setMaxUses] = useState('');
  const [days, setDays] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (!promoApi.enabled) return <StateMessage title="Codes promo indisponibles" message="Les codes promo demandent une connexion au serveur Kreya." />;
  if (loadError) return <StateMessage title="Codes promo indisponibles" message={loadError} actionLabel="Réessayer" onAction={reload} />;
  if (isLoading && !codes.length) return <LoadingView />;

  async function create() {
    const percentOff = Number(percent);
    if (!Number.isInteger(percentOff) || percentOff < 1 || percentOff > 90) { setError('Choisis une réduction entre 1 % et 90 %.'); return; }
    const uses = maxUses.trim() ? Number(maxUses) : undefined;
    if (uses !== undefined && (!Number.isInteger(uses) || uses < 1)) { setError('Le nombre d’utilisations doit être un entier positif.'); return; }
    setIsSaving(true);
    setError(null);
    setMessage(null);
    try {
      const created = await promoApi.create({
        code: code.trim(),
        percentOff,
        contentType: scope?.type,
        contentId: scope?.id,
        maxUses: uses,
        expiresAt: days ? new Date(Date.now() + days * 86_400_000).toISOString() : undefined,
      });
      setCodes((current) => [created, ...current]);
      setCode('');
      setMaxUses('');
      setMessage(`Code ${created.code} créé. Partage-le à tes clients.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Création impossible.');
    } finally {
      setIsSaving(false);
    }
  }

  async function toggle(item: PromoCode) {
    setBusyId(item.id);
    setError(null);
    try {
      const updated = await promoApi.setActive(item.id, !item.active);
      setCodes((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Modification impossible.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={isLoading} onRefresh={reload} tintColor={palette.green} />} style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, paddingBottom: 42, gap: 22 }}>
      <View style={{ padding: 18, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 14 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>Nouveau code</Text>
        <TextInput accessibilityLabel="Code promo" value={code} onChangeText={(value) => setCode(value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))} autoCapitalize="characters" autoCorrect={false} maxLength={24} placeholder="Ex. TABASKI20" placeholderTextColor={palette.muted} style={inputStyle} />

        <Text selectable style={{ color: palette.ink, fontWeight: '800' }}>Réduction</Text>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          {percents.map((value) => <Chip key={value} label={`${value} %`} selected={percent === String(value)} onPress={() => setPercent(String(value))} />)}
          <TextInput accessibilityLabel="Réduction en pourcentage" value={percent} onChangeText={(value) => setPercent(value.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" style={{ ...inputStyle, minHeight: 42, width: 58, paddingHorizontal: 6, textAlign: 'center' }} />
        </View>

        <Text selectable style={{ color: palette.ink, fontWeight: '800' }}>Valable sur</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="Tous mes contenus" selected={!scope} onPress={() => setScope(null)} />
          {paidContent.map((item) => <Chip key={`${item.type}-${item.id}`} label={item.title} selected={scope?.id === item.id && scope.type === item.type} onPress={() => setScope(item)} />)}
        </View>

        <Text selectable style={{ color: palette.ink, fontWeight: '800' }}>Durée</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {durations.map((item) => <Chip key={item.label} label={item.label} selected={days === item.days} onPress={() => setDays(item.days)} />)}
        </View>

        <TextInput accessibilityLabel="Nombre maximal d’utilisations" value={maxUses} onChangeText={(value) => setMaxUses(value.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="Utilisations max. (vide = illimité)" placeholderTextColor={palette.muted} style={inputStyle} />

        {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800', textAlign: 'center' }}>{error}</Text> : null}
        {message ? <Text selectable style={{ color: palette.green, fontWeight: '800', textAlign: 'center' }}>{message}</Text> : null}
        <PrimaryButton label={isSaving ? 'Création…' : 'Créer le code'} onPress={() => void create()} disabled={isSaving || code.trim().length < 3} />
        <Text selectable style={{ color: palette.muted, fontSize: 12, lineHeight: 18 }}>Chaque client peut utiliser un code une fois. La commission Kreya est calculée sur le prix réduit.</Text>
      </View>

      <View style={{ gap: 12 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>Mes codes</Text>
        {!codes.length ? <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Aucun code pour l’instant. Un code promo aide à relancer une vente ou à remercier tes premiers clients.</Text> : null}
        {codes.map((item) => <PromoRow key={item.id} item={item} busy={busyId === item.id} onToggle={() => void toggle(item)} />)}
      </View>
    </ScrollView>
  );
}

function PromoRow({ item, busy, onToggle }: { item: PromoCode; busy: boolean; onToggle: () => void }) {
  const live = item.status === 'active';
  const status = statusLabels[item.status];
  return (
    <View style={{ padding: 15, borderRadius: 19, backgroundColor: palette.white, borderWidth: 1, borderColor: live ? palette.mint : palette.line, gap: 8, opacity: live ? 1 : 0.75 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 17, fontWeight: '900', letterSpacing: 0.5 }}>{item.code}</Text>
        <Text selectable style={{ color: live ? palette.green : palette.muted, fontWeight: '900' }}>−{item.percentOff} %</Text>
      </View>
      <Text selectable style={{ color: palette.muted, fontSize: 12, lineHeight: 18 }}>
        {item.contentTitle ?? 'Tous mes contenus'} · {item.uses}{item.maxUses ? `/${item.maxUses}` : ''} utilisation{item.uses > 1 ? 's' : ''}
        {item.expiresAt ? ` · jusqu’au ${new Date(item.expiresAt).toLocaleDateString('fr-FR')}` : ''}
      </Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text selectable style={{ color: live ? palette.green : palette.coral, fontSize: 12, fontWeight: '900' }}>{status}</Text>
        <Pressable accessibilityRole="button" disabled={busy} hitSlop={10} onPress={onToggle}>
          <Text style={{ color: item.active ? palette.danger : palette.green, fontWeight: '900', opacity: busy ? 0.4 : 1 }}>{item.active ? 'Désactiver' : 'Réactiver'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress} style={{ maxWidth: '100%', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 99, backgroundColor: selected ? palette.green : palette.white, borderWidth: 1, borderColor: selected ? palette.green : palette.line }}>
      <Text numberOfLines={1} style={{ color: selected ? palette.white : palette.ink, fontWeight: '800', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}
