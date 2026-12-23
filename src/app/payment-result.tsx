import { Link, useLocalSearchParams, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { paymentStatusLabels } from '@/constants/payment-labels';
import { formatMoney } from '@/data/payment-countries';
import { usePayments } from '@/hooks/use-payments';
import type { BuyerPayment, PaymentStatus } from '@/types/payment';
import { getPaymentStatus, paymentsEnabled } from '@/utils/payment-gateway';

const POLL_DELAY = 3000;
const MAX_POLLS = 40;
const isOpen = (status: PaymentStatus) => status === 'pending' || status === 'processing';

const copy: Record<PaymentStatus, { title: string; message: string }> = {
  pending: { title: 'Paiement en attente', message: 'Valide la demande sur ton téléphone ou sur la page du prestataire. Cette page se met à jour toute seule.' },
  processing: { title: 'Paiement en traitement', message: 'Le prestataire vérifie ton paiement. Cette page se met à jour toute seule.' },
  succeeded: { title: 'Paiement confirmé', message: 'Ton contenu est déjà disponible.' },
  failed: { title: 'Paiement échoué', message: 'Rien n’a été débité sur Kreya. Tu peux réessayer ou choisir un autre moyen de paiement.' },
  cancelled: { title: 'Paiement annulé', message: 'Tu peux relancer l’achat quand tu veux.' },
  expired: { title: 'Paiement expiré', message: 'Le délai de validation est dépassé. Relance l’achat pour recommencer.' },
  refunded: { title: 'Paiement remboursé', message: 'L’accès au contenu a été retiré.' },
};

export default function PaymentResultScreen() {
  const { reference } = useLocalSearchParams<{ reference?: string }>();
  const { payments, savePayment } = usePayments();
  const [latest, setLatest] = useState<BuyerPayment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [isPolling, setIsPolling] = useState(paymentsEnabled);
  const payment = latest ?? payments.find((item) => item.providerReference === reference);

  useEffect(() => {
    if (!reference || !paymentsEnabled) return;
    let active = true;
    let polls = 0;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      polls += 1;
      let finished = polls >= MAX_POLLS;
      try {
        const result = await getPaymentStatus(reference);
        if (!active) return;
        if (result.payment) { setLatest(result.payment); savePayment(result.payment); }
        setError(null);
        finished ||= !isOpen(result.status);
      } catch (caught) {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : 'Vérification impossible.');
      }
      if (finished) setIsPolling(false);
      else timer = setTimeout(check, POLL_DELAY);
    };
    void check();
    return () => { active = false; clearTimeout(timer); };
    // `savePayment` change à chaque rendu mais garde le même effet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference, round]);

  const recheck = () => { setIsPolling(true); setRound((value) => value + 1); };

  if (!payment) {
    if (isPolling && reference && !error) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, backgroundColor: palette.canvas }}><ActivityIndicator color={palette.green} size="large" /><Text style={{ color: palette.muted }}>Vérification du paiement…</Text></View>;
    return <StateMessage title="Paiement introuvable" message={error ?? 'Vérifie la liste de tes paiements.'} actionLabel="Réessayer" onAction={recheck} />;
  }

  const { status } = payment;
  const succeeded = status === 'succeeded';
  const waiting = isOpen(status);
  const successAction: Record<string, { label: string; href: Href }> = {
    course: { label: 'Ouvrir ma formation', href: { pathname: '/course/[id]', params: { id: payment.itemId } } as Href },
    live: { label: 'Voir mon live', href: { pathname: '/live/[id]', params: { id: payment.itemId } } as unknown as Href },
    community: { label: 'Entrer dans la communauté', href: { pathname: '/group/[id]', params: { id: payment.itemId } } as unknown as Href },
  };
  const action: { label: string; href: Href } = succeeded
    ? successAction[payment.itemType] ?? { label: 'Ouvrir ma bibliothèque', href: '/library' }
    : waiting ? { label: 'Voir mes paiements', href: '/transactions' }
      : { label: 'Relancer l’achat', href: { pathname: '/checkout/[productId]', params: { productId: payment.itemId, itemType: payment.itemType } } as Href };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, paddingBottom: 42, gap: 22 }}>
      <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: 12, paddingVertical: 22 }}>
        <View style={{ width: 82, height: 82, borderRadius: 41, backgroundColor: succeeded ? palette.greenSoft : palette.peach, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: succeeded ? palette.green : palette.coral, fontSize: 40, fontWeight: '900' }}>{succeeded ? '✓' : waiting ? '◷' : '×'}</Text>
        </View>
        <Text selectable style={{ color: palette.ink, fontSize: 27, fontWeight: '900', textAlign: 'center' }}>{copy[status].title}</Text>
        <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>{copy[status].message}</Text>
        {waiting && isPolling ? <ActivityIndicator color={palette.green} /> : null}
        {waiting && !isPolling ? <Pressable accessibilityRole="button" onPress={recheck} style={{ padding: 10 }}><Text style={{ color: palette.blue, fontWeight: '900' }}>Vérifier à nouveau</Text></Pressable> : null}
        {waiting && payment.checkoutUrl ? <Pressable accessibilityRole="link" onPress={() => { if (process.env.EXPO_OS === 'web') globalThis.location.assign(payment.checkoutUrl!); else void WebBrowser.openBrowserAsync(payment.checkoutUrl!); }} style={{ padding: 10 }}><Text style={{ color: palette.blue, fontWeight: '900' }}>Reprendre le paiement</Text></Pressable> : null}
      </View>
      <View style={{ padding: 18, borderRadius: 23, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 12 }}>
        <ReceiptRow label={({ course: 'Formation', live: 'Live', community: 'Communauté' } as Record<string, string>)[payment.itemType] ?? 'Produit'} value={payment.itemTitle} />
        <ReceiptRow label="Vendu par" value={payment.creatorName} />
        <ReceiptRow label="Montant" value={formatMoney(payment.amount, payment.currency)} />
        <ReceiptRow label="Moyen" value={payment.methodLabel} />
        <ReceiptRow label="Statut" value={paymentStatusLabels[status]} />
        <ReceiptRow label="Référence" value={payment.orderReference ?? payment.providerReference} />
        <ReceiptRow label="Date" value={new Date(payment.paidAt ?? payment.createdAt).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })} />
      </View>
      <Link href={action.href} replace asChild>
        <Pressable accessibilityRole="button" style={{ minHeight: 54, borderRadius: 18, backgroundColor: palette.coral, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: palette.white, fontWeight: '900' }}>{action.label}</Text></Pressable>
      </Link>
      <Link href="/marketplace" replace asChild><Pressable style={{ padding: 14 }}><Text style={{ textAlign: 'center', color: palette.green, fontWeight: '900' }}>Continuer à explorer</Text></Pressable></Link>
    </ScrollView>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return <View style={{ flexDirection: 'row', gap: 12, justifyContent: 'space-between' }}><Text selectable style={{ color: palette.muted }}>{label}</Text><Text selectable numberOfLines={2} style={{ flex: 1, color: palette.ink, textAlign: 'right', fontWeight: '800' }}>{value}</Text></View>;
}
