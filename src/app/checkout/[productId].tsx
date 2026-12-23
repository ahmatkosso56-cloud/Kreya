import { router, useLocalSearchParams, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { chargeCurrencyFor, formatMoney, paymentCountries, paymentMethodsFor } from '@/data/payment-countries';
import { useCatalogItem } from '@/hooks/use-catalog-item';
import { usePayments } from '@/hooks/use-payments';
import { useSession } from '@/providers/session-provider';
import type { PaymentMethod, PaymentMethodKind } from '@/types/payment';
import { ApiRequestError } from '@/utils/api-client';
import { confirmDemoPayment, createAttemptKey, createPaymentIntent, paymentsEnabled } from '@/utils/payment-gateway';

const kinds: { kind: PaymentMethodKind; title: string }[] = [
  { kind: 'mobile_money', title: 'Mobile Money' },
  { kind: 'card', title: 'Carte bancaire' },
  { kind: 'crypto', title: 'Cryptomonnaie' },
];

export default function CheckoutScreen() {
  const { productId, itemType: itemTypeParam } = useLocalSearchParams<{ productId: string; itemType?: string }>();
  const itemType = itemTypeParam === 'course' ? 'course' : 'product';
  const { item, isLoading, error: loadError, reload } = useCatalogItem(itemType, productId);
  const { user } = useSession();
  const { savePayment } = usePayments();
  const [countryCode, setCountryCode] = useState('SN');
  const [methodId, setMethodId] = useState('');
  const [phone, setPhone] = useState('');
  const [isPaying, setIsPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Même clé tant que l’acheteur relance la même demande : une coupure réseau ne crée pas deux paiements.
  const attempt = useRef<{ request: string; key: string } | null>(null);

  if (!item && isLoading) return <LoadingView />;
  if (!item) return <StateMessage title="Contenu indisponible" message={loadError ?? undefined} actionLabel="Réessayer" onAction={reload} />;

  const country = paymentCountries.find((entry) => entry.code === countryCode) ?? paymentCountries[0];
  const methods = paymentMethodsFor(country, item.currency);
  const method = methods.find((entry) => entry.id === methodId) ?? methods[0];
  const currency = chargeCurrencyFor(country, item.currency);
  const price = formatMoney(item.price, currency);
  const needsPhone = method.kind === 'mobile_money';

  async function pay() {
    if (!item || !user) return;
    if (needsPhone && phone.replace(/\D/g, '').length < 8) {
      setError('Entre le numéro Mobile Money complet, avec l’indicatif du pays.');
      return;
    }
    const customerPhone = needsPhone ? phone.trim() : undefined;
    const request = [item.id, countryCode, method.id, customerPhone].join('|');
    if (attempt.current?.request !== request) attempt.current = { request, key: createAttemptKey() };
    setIsPaying(true);
    setError(null);
    try {
      const intent = await createPaymentIntent({ itemType, itemId: item.id, itemTitle: item.title, productId: item.id, productTitle: item.title, creatorName: item.creatorName, buyerId: user.id, countryCode, currency, amount: item.price, method, customerPhone, customerEmail: user.email }, attempt.current.key);
      if (intent.demo && intent.status === 'pending') await confirmDemoPayment(intent.providerReference);
      if (!paymentsEnabled) {
        const now = new Date().toISOString();
        savePayment({ id: intent.providerReference, itemType, itemId: item.id, itemTitle: item.title, creatorName: item.creatorName, countryCode, currency, amount: item.price, methodLabel: method.label, demo: true, status: 'succeeded', providerReference: intent.providerReference, createdAt: now, paidAt: now });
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
        <Text selectable style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>{itemType === 'course' ? 'FORMATION' : 'PRODUIT'}</Text>
        <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>{item.title}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Text selectable style={{ flex: 1, color: palette.muted }}>{item.creatorName}</Text>
          <Text selectable style={{ color: palette.green, fontSize: 18, fontWeight: '900' }}>{price}</Text>
        </View>
      </View>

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
