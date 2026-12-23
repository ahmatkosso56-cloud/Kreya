import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';

import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { formatMoney } from '@/data/payment-countries';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { CreatorCustomer } from '@/types/creator-insights';
import { creatorInsightsApi } from '@/utils/creator-insights-api';
import { exportCsv, toCsv } from '@/utils/csv';

const formatDate = (value: string) => new Date(value).toLocaleDateString('fr-FR');
const formatSpent = (spent: CreatorCustomer['spent']) => spent.length ? spent.map((entry) => formatMoney(entry.amount, entry.currency)).join(' + ') : 'Gratuit';

export default function CreatorCustomersScreen() {
  const { user } = useSession();
  const [customers, setCustomers] = useState<CreatorCustomer[]>([]);
  const { isLoading, error, reload } = useRemoteLoad(creatorInsightsApi.enabled && user ? `creator-customers.${user.id}` : null, () => creatorInsightsApi.customers(), setCustomers);
  const [query, setQuery] = useState('');
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const search = query.trim().toLocaleLowerCase('fr');
  const visible = search
    ? customers.filter((customer) => [customer.name, ...customer.items].some((value) => value.toLocaleLowerCase('fr').includes(search)))
    : customers;
  const paying = customers.filter((customer) => customer.spent.length).length;

  async function exportList() {
    setExportMessage(null);
    const csv = toCsv(
      ['Nom', 'Contenus', 'Achats', 'Total payé', 'Premier achat', 'Dernier achat'],
      visible.map((customer) => [customer.name, customer.itemCount, customer.items.join(', '), formatSpent(customer.spent), formatDate(customer.firstAt), formatDate(customer.lastAt)]),
    );
    try {
      await exportCsv(`clients-kreya-${new Date().toISOString().slice(0, 10)}.csv`, csv);
      setExportMessage(`${visible.length} client${visible.length === 1 ? '' : 's'} exporté${visible.length === 1 ? '' : 's'}.`);
    } catch {
      setExportMessage('Export impossible sur cet appareil.');
    }
  }

  if (isLoading && !customers.length) return <LoadingView />;
  if (error && !customers.length) return <StateMessage icon="!" title="Chargement impossible" message={error} actionLabel="Réessayer" onAction={reload} />;
  if (!customers.length) return <StateMessage icon="☺" title="Pas encore de client" message="Dès qu’une personne achète ou rejoint un de tes contenus, elle apparaît ici." actionLabel="Actualiser" onAction={reload} />;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 42 }} refreshControl={<RefreshControl refreshing={isLoading} onRefresh={reload} />}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stat label="Clients" value={String(customers.length)} />
        <Stat label="Clients payants" value={String(paying)} />
      </View>
      <TextInput accessibilityLabel="Rechercher un client" value={query} onChangeText={setQuery} placeholder="Nom ou contenu acheté" placeholderTextColor="#8A958F" style={{ minHeight: 50, paddingHorizontal: 15, borderRadius: 16, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, color: palette.ink }} />
      <Pressable accessibilityRole="button" onPress={() => void exportList()} disabled={!visible.length} style={{ minHeight: 48, borderRadius: 16, backgroundColor: palette.green, alignItems: 'center', justifyContent: 'center', opacity: visible.length ? 1 : 0.5 }}>
        <Text style={{ color: palette.white, fontWeight: '900' }}>⤓ Exporter en CSV · {visible.length} client{visible.length === 1 ? '' : 's'}</Text>
      </Pressable>
      {exportMessage ? <Text selectable accessibilityLiveRegion="polite" style={{ color: palette.green, textAlign: 'center', fontWeight: '800' }}>{exportMessage}</Text> : null}
      <Text selectable style={{ color: palette.muted, fontSize: 12, lineHeight: 18 }}>Pour protéger tes clients, Kreya ne partage pas leur e-mail ni leur numéro. Tu peux leur écrire dans tes communautés.</Text>
      {visible.map((customer) => (
        <View key={customer.id} style={{ padding: 16, gap: 8, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: palette.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: palette.green, fontWeight: '900' }}>{customer.name.charAt(0).toLocaleUpperCase('fr')}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text selectable numberOfLines={1} style={{ color: palette.ink, fontWeight: '900' }}>{customer.name}</Text>
              <Text selectable style={{ color: palette.muted, fontSize: 12 }}>Client depuis le {formatDate(customer.firstAt)}</Text>
            </View>
            <Text selectable style={{ color: palette.green, fontWeight: '900' }}>{formatSpent(customer.spent)}</Text>
          </View>
          <Text selectable numberOfLines={2} style={{ color: palette.ink, fontSize: 13, lineHeight: 19 }}>{customer.items.join(' · ')}</Text>
          <Text selectable style={{ color: palette.muted, fontSize: 12 }}>{customer.itemCount} contenu{customer.itemCount === 1 ? '' : 's'} · dernier achat le {formatDate(customer.lastAt)}</Text>
        </View>
      ))}
      {!visible.length ? <Text selectable style={{ color: palette.muted, textAlign: 'center' }}>Aucun client ne correspond à « {query} ».</Text> : null}
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, padding: 16, gap: 4, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
      <Text selectable style={{ color: palette.ink, fontSize: 24, fontWeight: '900' }}>{value}</Text>
      <Text selectable style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>{label}</Text>
    </View>
  );
}
