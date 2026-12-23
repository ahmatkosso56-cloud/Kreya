import { Link, type Href } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { paymentStatusLabels } from '@/constants/payment-labels';
import { formatMoney } from '@/data/payment-countries';
import { usePayments } from '@/hooks/use-payments';

export default function TransactionsScreen() {
  const { payments, isLoading, error, reload } = usePayments();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" refreshControl={<RefreshControl refreshing={isLoading && payments.length > 0} onRefresh={reload} tintColor={palette.green} />} style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 14 }}>
      {payments.map((payment) => {
        const paid = payment.status === 'succeeded';
        return (
          <Link key={payment.id} href={{ pathname: '/payment-result', params: { reference: payment.providerReference } } as Href} asChild>
            <Pressable accessibilityLabel={`Voir le reçu de ${payment.itemTitle}`} style={{ padding: 16, borderRadius: 21, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <Text style={{ flex: 1, color: palette.ink, fontSize: 15, fontWeight: '900' }}>{payment.itemTitle}</Text>
                <Text style={{ color: palette.green, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{formatMoney(payment.amount, payment.currency)}</Text>
              </View>
              <Text style={{ color: palette.muted, fontSize: 12 }}>{payment.methodLabel} · {new Date(payment.createdAt).toLocaleDateString('fr-FR')}</Text>
              <Text style={{ alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 99, overflow: 'hidden', backgroundColor: paid ? palette.greenSoft : palette.peach, color: paid ? palette.green : palette.coral, fontSize: 11, fontWeight: '900' }}>{paymentStatusLabels[payment.status]}</Text>
            </Pressable>
          </Link>
        );
      })}
      {!payments.length && isLoading ? <LoadingView /> : null}
      {error ? <StateMessage title="Chargement impossible" message={error} actionLabel="Réessayer" onAction={reload} /> : null}
      {!payments.length && !isLoading && !error ? <StateMessage icon="₣" title="Aucun paiement" message="Tes achats et leurs reçus apparaîtront ici." /> : null}
    </ScrollView>
  );
}
