import { useState } from 'react';
import { Text, View } from 'react-native';

import { AdminButton } from '@/components/admin/admin-button';
import { AdminCell, AdminListPage } from '@/components/admin/admin-list-page';
import { AdminReasonDialog, type AdminReasonRequest } from '@/components/admin/admin-reason-dialog';
import { adminColors } from '@/components/admin/admin-theme';
import { confirmAdminAction } from '@/components/admin/confirm-dialog';
import type { AdminDataColumn } from '@/components/admin/data-table';
import { StatCard } from '@/components/admin/stat-card';
import { StatusBadge } from '@/components/admin/status-badge';
import { badge, withdrawalBadges } from '@/constants/admin-labels';
import { withdrawalMethodLabels } from '@/constants/payment-labels';
import { formatMoney } from '@/data/payment-countries';
import { useAdminDashboard } from '@/hooks/use-admin-dashboard';
import { useAdminList } from '@/hooks/use-admin-list';
import type { WithdrawalRequest } from '@/types/payment';
import { adminApi, type AdminWithdrawal } from '@/utils/admin-api';

const filters = [{ value: 'all', label: 'Tous' }, ...['pending', 'approved', 'paid', 'rejected'].map((value) => ({ value, label: withdrawalBadges[value].label }))];

export default function AdminWithdrawalsScreen() {
  const list = useAdminList<AdminWithdrawal>('withdrawals', async (params) => (await adminApi.withdrawals(params)).withdrawals);
  const { dashboard, reload: reloadDashboard } = useAdminDashboard();
  const [request, setRequest] = useState<AdminReasonRequest | null>(null);
  const [destinations, setDestinations] = useState<Record<string, string>>({});

  const update = (withdrawal: AdminWithdrawal, action: 'approve' | 'reject' | 'mark_paid', note?: string) =>
    void list.run(withdrawal.id, async () => (await adminApi.updateWithdrawal(withdrawal.id, { action, ...(action === 'reject' ? { rejectionReason: note } : { adminNote: note || undefined }) })).withdrawal).then(reloadDashboard);

  const reveal = (withdrawal: AdminWithdrawal) => void list.run(withdrawal.id, async () => {
    const { destination } = await adminApi.withdrawalDestination(withdrawal.id);
    setDestinations((current) => ({ ...current, [withdrawal.id]: destination }));
    return withdrawal;
  });

  const columns: AdminDataColumn<AdminWithdrawal>[] = [
    { key: 'creator', header: 'Créateur', minWidth: 210, flex: 1.3, render: (withdrawal) => <AdminCell title={withdrawal.creator.name} lines={[withdrawal.creator.email, `Demandé le ${new Date(withdrawal.requestedAt).toLocaleDateString('fr-FR')}`]} /> },
    {
      key: 'amount', header: 'Montant', minWidth: 150, align: 'right', render: (withdrawal) => (
        <View style={{ alignItems: 'flex-end', gap: 7 }}>
          <AdminCell align="right" title={formatMoney(withdrawal.amount, withdrawal.currency)} />
          <StatusBadge {...badge(withdrawalBadges, withdrawal.status)} />
        </View>
      ),
    },
    {
      key: 'destination', header: 'Où envoyer', minWidth: 220, flex: 1.3, render: (withdrawal) => (
        <View style={{ gap: 7, alignItems: 'flex-start' }}>
          <Text selectable style={{ color: adminColors.text, fontWeight: '900' }}>{withdrawalMethodLabels[withdrawal.method as WithdrawalRequest['method']] ?? withdrawal.method}</Text>
          {destinations[withdrawal.id]
            ? <Text selectable style={{ color: adminColors.text, fontWeight: '800' }}>{destinations[withdrawal.id]}</Text>
            : <AdminButton compact label="Voir les coordonnées" disabled={list.busyId === withdrawal.id} onPress={() => reveal(withdrawal)} />}
        </View>
      ),
    },
    { key: 'wallet', header: 'Wallet', minWidth: 190, render: (withdrawal) => <AdminCell title={`${formatMoney(withdrawal.wallet.available, withdrawal.currency)} disponible`} lines={[`${formatMoney(withdrawal.wallet.totalWithdrawn, withdrawal.currency)} déjà retiré`, withdrawal.wallet.debtBalance > 0 && `${formatMoney(withdrawal.wallet.debtBalance, withdrawal.currency)} de dette`]} /> },
    {
      key: 'actions', header: 'Suivi', minWidth: 300, flex: 1.6,
      render: (withdrawal) => {
        const disabled = list.busyId === withdrawal.id;
        const isOpen = withdrawal.status === 'pending' || withdrawal.status === 'approved';
        const amount = formatMoney(withdrawal.amount, withdrawal.currency);
        if (!isOpen) return <AdminCell title={withdrawal.rejectionReason ? `Refusé : ${withdrawal.rejectionReason}` : withdrawal.paidAt ? `Payé le ${new Date(withdrawal.paidAt).toLocaleDateString('fr-FR')}` : '—'} lines={[withdrawal.adminNote]} />;
        return (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {withdrawal.status === 'pending' ? <AdminButton compact label="Approuver" disabled={disabled} onPress={() => confirmAdminAction(`Approuver le retrait de ${amount} ?`, `${withdrawal.creator.name} sera prévenu que l’envoi est en cours.`, () => update(withdrawal, 'approve'))} /> : null}
            <AdminButton compact label="Marquer payé" variant="primary" disabled={disabled} onPress={() => setRequest({ title: `${amount} envoyés à ${withdrawal.creator.name} ?`, message: 'Confirme seulement après avoir vraiment envoyé l’argent. Cette action est définitive.', placeholder: 'Référence de l’envoi (facultatif)', confirmLabel: 'Marquer payé', required: false, onConfirm: (note) => update(withdrawal, 'mark_paid', note) })} />
            <AdminButton compact label="Refuser" variant="danger" disabled={disabled} onPress={() => setRequest({ title: `Refuser le retrait de ${amount} ?`, message: 'Le montant revient dans le wallet du créateur, qui reçoit ton motif.', placeholder: 'Motif du refus', confirmLabel: 'Refuser', required: true, danger: true, onConfirm: (reason) => update(withdrawal, 'reject', reason) })} />
          </View>
        );
      },
    },
  ];

  return (
    <AdminListPage title="Retraits" subtitle="Vérifie la demande, envoie l’argent, puis marque-la payée." list={list} columns={columns} filters={filters} empty="Les demandes des créateurs apparaîtront ici.">
      {dashboard ? (
        <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
          <StatCard tone="warning" icon="↑" title="À envoyer" value={formatMoney(dashboard.pendingWithdrawals.amount)} detail={`${dashboard.pendingWithdrawals.count} demande(s)`} />
          <StatCard tone="neutral" icon="₣" title="Dans les wallets" value={formatMoney(dashboard.walletAvailable)} detail="Retirable par les créateurs" />
        </View>
      ) : null}
      <AdminReasonDialog request={request} onClose={() => setRequest(null)} />
    </AdminListPage>
  );
}
