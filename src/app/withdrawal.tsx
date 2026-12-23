import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { withdrawalMethodLabels } from '@/constants/payment-labels';
import { formatMoney } from '@/data/payment-countries';
import { useWallet } from '@/hooks/use-wallet';
import type { WithdrawalRequest } from '@/types/payment';
import { walletApi } from '@/utils/wallet-api';

const methods: { id: WithdrawalRequest['method']; field: string; placeholder: string }[] = [
  { id: 'mobile_money', field: 'Opérateur et numéro', placeholder: 'Wave · +221 77 000 00 00' },
  { id: 'bank', field: 'Coordonnées bancaires', placeholder: 'Titulaire et IBAN' },
  { id: 'crypto', field: 'Adresse du wallet', placeholder: 'Adresse USDC / USDT et réseau' },
];
const inputStyle = { minHeight: 54, paddingHorizontal: 16, borderRadius: 17, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, color: palette.ink } as const;

export default function WithdrawalScreen() {
  const { wallet, isLoading, error: loadError } = useWallet();
  const [methodId, setMethodId] = useState<WithdrawalRequest['method']>('mobile_money');
  const [amount, setAmount] = useState('');
  const [destination, setDestination] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const method = methods.find((item) => item.id === methodId) ?? methods[0];
  const numericAmount = Number(amount.replace(/\s/g, ''));
  const max = wallet.maxWithdrawable;
  const canWithdrawAll = !isLoading && max > 0;

  async function submit() {
    if (!Number.isInteger(numericAmount) || numericAmount <= 0 || numericAmount > max) { setError(`Choisis un montant entier, jusqu’à ${formatMoney(max, wallet.currency)}.`); return; }
    if (destination.trim().length < 5) { setError('Indique où envoyer l’argent.'); return; }
    setIsSubmitting(true);
    setError(null);
    try {
      if (!walletApi.enabled) throw new Error('Les retraits demandent une connexion au serveur Kreya.');
      await walletApi.withdraw({ amount: numericAmount, currency: wallet.currency, destination: destination.trim(), method: methodId });
      // Remplace l’écran du wallet pour afficher le nouveau solde.
      router.dismissTo('/creator-dashboard');
      router.push('/wallet');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Réessaie plus tard.');
    } finally { setIsSubmitting(false); }
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 20 }}>
      <View style={{ padding: 17, borderRadius: 20, backgroundColor: palette.greenSoft, gap: 4 }}>
        <Text selectable style={{ color: palette.muted, fontSize: 12 }}>Retirable maintenant</Text>
        <Text selectable style={{ color: palette.green, fontSize: 24, fontWeight: '900' }}>{isLoading ? '…' : formatMoney(max, wallet.currency)}</Text>
      </View>
      <View style={{ gap: 9 }}>
        <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>Méthode de retrait</Text>
        {methods.map((item) => (
          <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: item.id === methodId }} onPress={() => setMethodId(item.id)} style={{ minHeight: 54, paddingHorizontal: 15, borderRadius: 17, backgroundColor: methodId === item.id ? palette.greenSoft : palette.white, borderWidth: 1, borderColor: methodId === item.id ? palette.green : palette.line, justifyContent: 'center' }}>
            <Text style={{ color: palette.ink, fontWeight: '800' }}>{withdrawalMethodLabels[item.id]}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>Montant</Text>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canWithdrawAll }} disabled={!canWithdrawAll} hitSlop={10} onPress={() => setAmount(String(max))}><Text style={{ color: canWithdrawAll ? palette.blue : palette.muted, fontWeight: '900' }}>Tout retirer</Text></Pressable>
        </View>
        <TextInput accessibilityLabel="Montant à retirer" value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder="25 000" placeholderTextColor={palette.muted} style={inputStyle} />
      </View>
      <View style={{ gap: 8 }}>
        <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>{method.field}</Text>
        <TextInput accessibilityLabel={method.field} value={destination} onChangeText={setDestination} placeholder={method.placeholder} placeholderTextColor={palette.muted} style={inputStyle} />
      </View>
      <View style={{ padding: 15, borderRadius: 18, backgroundColor: palette.peach }}>
        <Text selectable style={{ color: palette.coral, fontSize: 12, lineHeight: 18 }}>L’équipe Kreya vérifie chaque demande avant l’envoi. Le montant est réservé pendant la vérification et te revient en cas de refus.</Text>
      </View>
      {error ?? loadError ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error ?? loadError}</Text> : null}
      <PrimaryButton label={isSubmitting ? 'Envoi…' : 'Envoyer la demande'} onPress={() => void submit()} disabled={isSubmitting || isLoading || !numericAmount || !destination.trim()} />
    </ScrollView>
  );
}
