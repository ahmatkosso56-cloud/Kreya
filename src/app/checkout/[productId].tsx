import { router, useLocalSearchParams, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { chargeCurrencyFor, formatMoney, paymentCountries, paymentMethodsFor } from '@/data/payment-countries';
import { useCatalogItem } from '@/hooks/use-catalog-item';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { usePayments } from '@/hooks/use-payments';
import { useSession } from '@/providers/session-provider';
import type { PaymentMethod, PaymentMethodKind } from '@/types/payment';
import { ApiRequestError } from '@/utils/api-client';
import { confirmDemoPayment, createAttemptKey, createPaymentIntent, paymentsEnabled } from '@/utils/payment-gateway';
import { communityApi } from '@/utils/community-api';
import { liveApi } from '@/utils/live-api';
import { promoApi, type PromoQuote } from '@/utils/promo-api';

const kinds: { kind: PaymentMethodKind; title: string }[] = [
  { kind: 'mobile_money', title: 'Mobile Money' },
  { kind: 'card', title: 'Carte bancaire' },
  { kind: 'crypto', title: 'Cryptomonnaie' },
];

export default function CheckoutScreen() {
  const { productId, itemType: itemTypeParam } = useLocalSearchParams<{ productId: string; itemType?: string }>();
  const itemType = itemTypeParam === 'course' || itemTypeParam === 'live' || itemTypeParam === 'community' ? itemTypeParam : 'product';
  const outsideCatalog = itemType === 'live' || itemType === 'community';
  const catalog = useCatalogItem(outsideCatalog ? 'product' : itemType, outsideCatalog ? undefined : productId);
  // Un live n’est pas dans le catalogue : on lit sa fiche directement.
  const [liveItem, setLiveItem] = useState<{ id: string; title: string; price: number; currency: string; creatorName: string } | null>(null);
  const liveState = useRemoteLoad(itemType === 'live' && productId ? `checkout-live.${productId}` : null, () => liveApi.get(productId), setLiveItem);
  // Une communauté premium non plus : on lit sa fiche.
  const [groupItem, setGroupItem] = useState<{ id: string; title: string; price: number; currency: string; creatorName: string } | null>(null);
  const groupState = useRemoteLoad(itemType === 'community' && productId ? `checkout-group.${productId}` : null, async () => {
    const group = await communityApi.get(productId);
    return { id: group.id, title: group.name, price: group.price ?? 0, currency: group.currency ?? 'XOF', creatorName: group.ownerName ?? '' };
  }, setGroupItem);
  const { item, isLoading, error: loadError, reload } = itemType === 'live' ? { item: liveItem, ...liveState } : itemType === 'community' ? { item: groupItem, ...groupState } : catalog;
  const { user } = useSession();
  const { savePayment } = usePayments();
  const [countryCode, setCountryCode] = useState('SN');
  const [methodId, setMethodId] = useState('');
  const [phone, setPhone] = useState('');
  const [isPaying, setIsPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [promo, setPromo] = useState<PromoQuote | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [isCheckingPromo, setIsCheckingPromo] = useState(false);
  // Même clé tant que l’acheteur relance la même demande : une coupure réseau ne crée pas deux paiements.
  const attempt = useRef<{ request: string; key: string } | null>(null);

  if (!item && isLoading) return <LoadingView />;
  if (!item) return <StateMessage title="Contenu indisponible" message={loadError ?? undefined} actionLabel="Réessayer" onAction={reload} />;

  const country = paymentCountries.find((entry) => entry.code === countryCode) ?? paymentCountries[0];
  const methods = paymentMethodsFor(country, item.currency);
  const method = methods.find((entry) => entry.id === methodId) ?? methods[0];
  const currency = chargeCurrencyFor(country, item.currency);
  const amount = promo?.amount ?? item.price;
  const price = formatMoney(amount, currency);
  const needsPhone = method.kind === 'mobile_money';

  async function applyPromo() {
    if (!item || !promoInput.trim()) return;
    setIsCheckingPromo(true);
    setPromoError(null);
    try {
      if (itemType === 'live' || itemType === 'community') return;
      setPromo(await promoApi.check({ itemType, itemId: item.id, code: promoInput.trim() }));
    } catch (caught) {
      setPromo(null);
      setPromoError(caught instanceof Error ? caught.message : 'Code impossible à vérifier.');
    } finally {
      setIsCheckingPromo(false);
    }
  }

  function removePromo() {
    setPromo(null);
    setPromoInput('');
    setPromoError(null);
  }

  async function pay() {
    if (!item || !user) return;
    if (needsPhone && phone.replace(/\D/g, '').length < 8) {
      setError('Entre le numéro Mobile Money complet, avec l’indicatif du pays.');
      return;
    }
    const customerPhone = needsPhone ? phone.trim() : undefined;
    const request = [item.id, countryCode, method.id, customerPhone, promo?.code].join('|');
    if (attempt.current?.request !== request) attempt.current = { request, key: createAttemptKey() };
    setIsPaying(true);
    setError(null);
    try {
      const intent = await createPaymentIntent({ itemType, itemId: item.id, itemTitle: item.title, productId: item.id, productTitle: item.title, creatorName: item.creatorName, buyerId: user.id, countryCode, currency, amount, method, customerPhone, customerEmail: user.email, promoCode: promo?.code }, attempt.current.key);
      if (intent.demo && intent.status === 'pending') await confirmDemoPayment(intent.providerReference);
      if (!paymentsEnabled) {
        const now = new Date().toISOString();
        savePayment({ id: intent.providerReference, itemType, itemId: item.id, itemTitle: item.title, creatorName: item.creatorName, countryCode, currency, amount, methodLabel: method.label, demo: true, status: 'succeeded', providerReference: intent.providerReference, createdAt: now, paidAt: now });
      }
      if (intent.checkoutUrl && process.env.EXPO_OS === 'web') {
        // Même onglet : les navigateurs bloquent une fenêtre ouverte après un appel réseau.
        globalThis.location.assign(intent.checkoutUrl);
        return;
      }
      if (intent.checkoutUrl) await WebBrowser.openBrowserAsync(intent.checkoutUrl, { controlsColor: palette.green });
      router.replace({ pathname: '/payment-result', params: { reference: intent.providerReference } } as Href);
    } catch (caught) {
      // Tentative close côté serveur : la prochaine doit être une nouvelle demande.
      if (caught instanceof ApiRequestError && caught.code === 'PAYMENT_CLOSED') attempt.current = null;
      setError(caught instanceof Error ? caught.message : 'Réessaie dans quelques instants.');
    } finally {
      setIsPaying(false);
    }
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, paddingBottom: 42, gap: 22 }}>
      <View style={{ padding: 18, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 10 }}>
        <Text selectable style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>{{ course: 'FORMATION', live: 'PLACE POUR UN LIVE', community: 'ACCÈS À VIE À UNE COMMUNAUTÉ', product: 'PRODUIT' }[itemType]}</Text>
        <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>{item.title}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Text selectable style={{ flex: 1, color: palette.muted }}>{item.creatorName}</Text>
          <View style={{ alignItems: 'flex-end' }}>
            {promo ? <Text selectable style={{ color: palette.muted, fontSize: 13, textDecorationLine: 'line-through' }}>{formatMoney(item.price, currency)}</Text> : null}
            <Text selectable style={{ color: palette.green, fontSize: 18, fontWeight: '900' }}>{price}</Text>
          </View>
        </View>
      </View>

      {promoApi.enabled && !outsideCatalog ? (
        <View style={{ gap: 8 }}>
          {promo ? (
            <View style={{ minHeight: 52, paddingHorizontal: 15, borderRadius: 16, backgroundColor: palette.greenSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <Text selectable style={{ flex: 1, color: palette.green, fontWeight: '900' }}>Code {promo.code} : −{promo.percentOff} %</Text>
              <Pressable accessibilityRole="button" hitSlop={10} onPress={removePromo}><Text style={{ color: palette.muted, fontWeight: '800' }}>Retirer</Text></Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput accessibilityLabel="Code promo" value={promoInput} onChangeText={(value) => { setPromoInput(value.toUpperCase()); setPromoError(null); }} autoCapitalize="characters" autoCorrect={false} maxLength={24} placeholder="Code promo" placeholderTextColor={palette.muted} onSubmitEditing={() => void applyPromo()} style={{ flex: 1, minHeight: 52, paddingHorizontal: 15, borderRadius: 16, backgroundColor: palette.white, borderWidth: 1, borderColor: promoError ? palette.danger : palette.line, color: palette.ink }} />
              <Pressable accessibilityRole="button" disabled={isCheckingPromo || !promoInput.trim()} onPress={() => void applyPromo()} style={{ minHeight: 52, paddingHorizontal: 18, borderRadius: 16, backgroundColor: palette.ink, alignItems: 'center', justifyContent: 'center', opacity: isCheckingPromo || !promoInput.trim() ? 0.4 : 1 }}>
                <Text style={{ color: palette.white, fontWeight: '900' }}>{isCheckingPromo ? '…' : 'Appliquer'}</Text>
              </Pressable>
            </View>
          )}
          {promoError ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, fontSize: 13, fontWeight: '800' }}>{promoError}</Text> : null}
        </View>
      ) : null}

      <View style={{ gap: 10 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 17, fontWeight: '900' }}>Pays de paiement</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {paymentCountries.map((entry) => {
            const selected = entry.code === countryCode;
            return (
              <Pressable key={entry.code} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => setCountryCode(entry.code)} style={{ paddingHorizontal: 14, paddingVertical: 11, borderRadius: 99, backgroundColor: selected ? palette.green : palette.white, borderWidth: 1, borderColor: selected ? palette.green : palette.line }}>
                <Text style={{ color: selected ? palette.white : palette.ink, fontWeight: '800' }}>{entry.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={{ gap: 16 }}>
        {kinds.map(({ kind, title }) => {
          const entries = methods.filter((entry) => entry.kind === kind);
          if (!entries.length) return null;
          return (
            <View key={kind} style={{ gap: 9 }}>
              <Text selectable style={{ color: palette.muted, fontSize: 12, fontWeight: '900' }}>{title.toUpperCase()}</Text>
              {entries.map((entry) => <MethodRow key={entry.id} method={entry} selected={entry.id === method.id} onPress={() => setMethodId(entry.id)} />)}
            </View>
          );
        })}
      </View>

      {needsPhone ? (
        <View style={{ gap: 8 }}>
          <Text selectable style={{ color: palette.ink, fontWeight: '800' }}>Numéro {method.label}</Text>
          <TextInput accessibilityLabel={`Numéro ${method.label}`} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Ex. +221 77 000 00 00" placeholderTextColor={palette.muted} style={{ minHeight: 54, paddingHorizontal: 16, borderRadius: 17, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, color: palette.ink }} />
        </View>
      ) : null}

      {error ? <Text selectable accessibilityRole="alert" style={{ padding: 14, borderRadius: 16, backgroundColor: '#FDE8E5', color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}
      <PrimaryButton label={isPaying ? 'Traitement…' : `Payer ${price}`} disabled={isPaying || item.price <= 0} onPress={() => void pay()} />
      <Text selectable style={{ color: palette.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' }}>Ton accès s’ouvre dès que le paiement est confirmé.</Text>
    </ScrollView>
  );
}

function MethodRow({ method, selected, onPress }: { method: PaymentMethod; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress} style={{ minHeight: 58, paddingHorizontal: 15, borderRadius: 18, backgroundColor: selected ? palette.greenSoft : palette.white, borderWidth: 1.5, borderColor: selected ? palette.green : palette.line, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: selected ? palette.green : palette.line, alignItems: 'center', justifyContent: 'center' }}>
        {selected ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: palette.green }} /> : null}
      </View>
      <Text style={{ flex: 1, color: palette.ink, fontWeight: '800' }}>{method.label}</Text>
    </Pressable>
  );
}
