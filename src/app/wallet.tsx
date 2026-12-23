import { Link } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { withdrawalMethodLabels, withdrawalStatusLabels } from '@/constants/payment-labels';
import { formatMoney } from '@/data/payment-countries';
import { useWallet } from '@/hooks/use-wallet';
import type { RemoteWalletTransaction } from '@/utils/wallet-api';

export default function WalletScreen() {
  const { wallet, isLoading, error, reload } = useWallet();
  const money = (amount: number) => formatMoney(amount, wallet.currency);
  // « sale_released » double l’écriture « sale_pending » d’une même vente : une seule ligne par vente.
  const sales = wallet.transactions.filter((item) => item.kind === 'sale_pending' || item.kind === 'sale_credit').slice(0, 10);

  if (error) return <StateMessage title="Wallet indisponible" message={error} actionLabel="Réessayer" onAction={reload} />;
  if (isLoading && !wallet.transactions.length) return <LoadingView />;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" refreshControl={<RefreshControl refreshing={isLoading} onRefresh={reload} tintColor={palette.green} />} style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, paddingBottom: 42, gap: 22 }}>
      <View style={{ padding: 22, borderRadius: 28, backgroundColor: palette.green, gap: 9, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', width: 150, height: 150, borderRadius: 75, right: -40, top: -55, backgroundColor: palette.mint, opacity: 0.3 }} />
        <Text selectable style={{ color: palette.mint, fontSize: 12, fontWeight: '900' }}>RETIRABLE MAINTENANT</Text>
        <Text selectable style={{ color: palette.white, fontSize: 34, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{money(wallet.maxWithdrawable)}</Text>
        <Text selectable style={{ color: '#D7E9E1', fontSize: 13 }}>Déjà versé : {money(wallet.totalWithdrawn)}</Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Metric label="En sécurisation (7 jours)" value={money(wallet.pendingBalance)} />
        <Metric label="Retraits en cours" value={money(wallet.pendingWithdrawalBalance)} />
      </View>
      {wallet.debtBalance > 0 ? (
        <Text selectable style={{ padding: 15, borderRadius: 18, backgroundColor: palette.peach, color: palette.coral, lineHeight: 20 }}>
          {money(wallet.debtBalance)} à régulariser après un remboursement client. Ce montant sera déduit de tes prochaines ventes.
        </Text>
      ) : null}

      <Link href="/withdrawal" asChild>
        <Pressable accessibilityRole="button" disabled={wallet.maxWithdrawable <= 0} style={{ minHeight: 54, borderRadius: 18, backgroundColor: wallet.maxWithdrawable > 0 ? palette.coral : '#A7B0AB', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: palette.white, fontWeight: '900' }}>{wallet.maxWithdrawable > 0 ? 'Demander un retrait' : 'Rien à retirer pour l’instant'}</Text>
        </Pressable>
      </Link>

      <View style={{ gap: 12 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>Dernières ventes</Text>
        {sales.map((item) => <SaleRow key={item.id} item={item} />)}
        {!sales.length ? <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Aucune vente pour l’instant. Chaque vente devient retirable 7 jours après le paiement.</Text> : null}
      </View>

      {wallet.withdrawals.length ? (
        <View style={{ gap: 10 }}>
          <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>Retraits</Text>
          {wallet.withdrawals.map((item) => (
            <View key={item.id} style={{ padding: 15, borderRadius: 18, backgroundColor: palette.sand, flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text selectable style={{ color: palette.ink, fontWeight: '800' }}>{withdrawalMethodLabels[item.method] ?? item.method}</Text>
                <Text selectable style={{ color: palette.muted, fontSize: 12 }}>{withdrawalStatusLabels[item.status]} · {new Date(item.createdAt).toLocaleDateString('fr-FR')}</Text>
              </View>
              <Text selectable style={{ color: item.status === 'rejected' || item.status === 'cancelled' ? palette.muted : palette.coral, fontWeight: '900' }}>{formatMoney(item.amount, item.currency)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

function SaleRow({ item }: { item: RemoteWalletTransaction }) {
  const cancelled = item.refunded || item.status === 'cancelled';
  const statusLabel = cancelled ? 'Remboursée' : item.status === 'pending' ? 'En sécurisation' : 'Disponible';
  return (
    <View style={{ padding: 15, borderRadius: 18, backgroundColor: palette.white, flexDirection: 'row', gap: 12, justifyContent: 'space-between' }}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text selectable numberOfLines={1} style={{ color: palette.ink, fontWeight: '800' }}>{item.itemTitle ?? item.description}</Text>
        <Text selectable style={{ color: palette.muted, fontSize: 12 }}>
          {new Date(item.createdAt).toLocaleDateString('fr-FR')}{item.saleAmount ? ` · Vente ${formatMoney(item.saleAmount, item.currency)}` : ''}{item.platformFee ? ` · Commission ${formatMoney(item.platformFee, item.currency)}` : ''}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 3 }}>
        <Text selectable style={{ color: cancelled ? palette.muted : palette.green, fontWeight: '900', textDecorationLine: cancelled ? 'line-through' : 'none' }}>+{formatMoney(item.amount, item.currency)}</Text>
        <Text selectable style={{ color: !cancelled && item.status === 'pending' ? palette.coral : palette.muted, fontSize: 11, fontWeight: '800' }}>{statusLabel}</Text>
      </View>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, padding: 15, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 6 }}>
      <Text selectable style={{ color: palette.muted, fontSize: 11, fontWeight: '800' }}>{label}</Text>
      <Text selectable style={{ color: palette.ink, fontSize: 17, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{value}</Text>
    </View>
  );
}
