import { useState } from 'react';
import { View } from 'react-native';

import { AdminButton } from '@/components/admin/admin-button';
import { AdminCell, AdminListPage } from '@/components/admin/admin-list-page';
import { AdminReasonDialog, type AdminReasonRequest } from '@/components/admin/admin-reason-dialog';
import type { AdminDataColumn } from '@/components/admin/data-table';
import { StatCard } from '@/components/admin/stat-card';
import { StatusBadge } from '@/components/admin/status-badge';
import { badge, contentTypeLabels, paymentBadges } from '@/constants/admin-labels';
import { formatMoney } from '@/data/payment-countries';
import { useAdminDashboard } from '@/hooks/use-admin-dashboard';
import { useAdminList } from '@/hooks/use-admin-list';
import { adminApi, type AdminPayment } from '@/utils/admin-api';

const filters = [{ value: 'all', label: 'Tous' }, ...['succeeded', 'pending', 'failed', 'refunded'].map((value) => ({ value, label: paymentBadges[value].label }))];

export default function AdminPaymentsScreen() {
  const list = useAdminList<AdminPayment>('payments', async (params) => (await adminApi.payments(params)).payments);
  const { dashboard, reload: reloadDashboard } = useAdminDashboard();
  const [request, setRequest] = useState<AdminReasonRequest | null>(null);

  function askRefund(payment: AdminPayment) {
    setRequest({
      title: `Rembourser ${formatMoney(payment.amount, payment.currency)} ?`,
      message: `Rends d’abord l’argent à ${payment.buyer.name} depuis le compte ${payment.provider} : Kreya ne le fait pas à ta place. Ici, l’accès au contenu est retiré et la part du créateur est reprise.`,
      placeholder: 'Motif du remboursement',
      confirmLabel: 'Enregistrer le remboursement',
      required: true,
      danger: true,
      onConfirm: (reason) => void list.run(payment.id, async () => (await adminApi.refundPayment(payment.id, reason)).payment).then(reloadDashboard),
    });
  }

  const columns: AdminDataColumn<AdminPayment>[] = [
    { key: 'content', header: 'Contenu', minWidth: 240, flex: 1.5, render: (payment) => <AdminCell title={payment.itemTitle} lines={[contentTypeLabels[payment.itemType] ?? payment.itemType, payment.orderReference || payment.providerReference]} /> },
    {
      key: 'amount', header: 'Montant', minWidth: 150, align: 'right', render: (payment) => (
        <View style={{ alignItems: 'flex-end', gap: 7 }}>
          <AdminCell align="right" title={formatMoney(payment.amount, payment.currency)} />
          <StatusBadge {...badge(paymentBadges, payment.status)} />
        </View>
      ),
    },
    { key: 'people', header: 'Client → créateur', minWidth: 230, flex: 1.3, render: (payment) => <AdminCell title={payment.buyer.name} lines={[payment.buyer.email, payment.creator && `→ ${payment.creator.name}`]} /> },
    { key: 'provider', header: 'Moyen', minWidth: 150, render: (payment) => <AdminCell title={payment.methodLabel || payment.provider} lines={[payment.methodLabel ? payment.provider : null]} /> },
    { key: 'split', header: 'Répartition', minWidth: 210, render: (payment) => <AdminCell title={`${formatMoney(payment.creatorNet, payment.currency)} créateur`} lines={[`${formatMoney(payment.platformFee, payment.currency)} commission Kreya`, payment.providerFee > 0 && `${formatMoney(payment.providerFee, payment.currency)} de frais`]} /> },
    { key: 'date', header: 'Date', minWidth: 130, render: (payment) => new Date(payment.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) },
    { key: 'actions', header: 'Action', minWidth: 175, render: (payment) => payment.status === 'succeeded' ? <AdminButton compact label="Rembourser" variant="danger" disabled={list.busyId === payment.id} onPress={() => askRefund(payment)} /> : <View /> },
  ];

  return (
    <AdminListPage title="Paiements" subtitle="Chaque achat, son moyen de paiement et sa répartition." list={list} columns={columns} filters={filters} empty="Les achats apparaîtront ici.">
      {dashboard ? (
        <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
          <StatCard tone="success" icon="✓" title="Ventes" value={formatMoney(dashboard.payments.succeeded.amount)} detail={`${dashboard.payments.succeeded.count} paiement(s) réussi(s)`} />
          <StatCard tone="info" icon="K" title="Net Kreya" value={formatMoney(dashboard.commissions.net)} detail={`${formatMoney(dashboard.commissions.providerFees)} de frais prestataire`} />
          <StatCard tone="warning" icon="…" title="En attente" value={String(dashboard.payments.pending.count)} detail={formatMoney(dashboard.payments.pending.amount)} />
          <StatCard tone="danger" icon="!" title="Échoués" value={String(dashboard.payments.failed.count)} detail={formatMoney(dashboard.payments.failed.amount)} />
        </View>
      ) : null}
      <AdminReasonDialog request={request} onClose={() => setRequest(null)} />
    </AdminListPage>
  );
}
