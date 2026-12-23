import { AdminCell, AdminListPage } from '@/components/admin/admin-list-page';
import type { AdminDataColumn } from '@/components/admin/data-table';
import { auditLabels, contentTypeLabels } from '@/constants/admin-labels';
import { formatMoney } from '@/data/payment-countries';
import { useAdminList } from '@/hooks/use-admin-list';
import { adminApi, type AdminAuditEvent } from '@/utils/admin-api';

const entityLabels: Record<string, string> = { ...contentTypeLabels, withdrawal: 'Retrait', payment: 'Paiement', user: 'Compte', creator_wallet: 'Wallet créateur' };

const columns: AdminDataColumn<AdminAuditEvent>[] = [
  { key: 'date', header: 'Date', minWidth: 140, render: (event) => new Date(event.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) },
  { key: 'action', header: 'Action', minWidth: 250, flex: 1.4, render: (event) => <AdminCell title={auditLabels[event.action] ?? event.action} lines={[event.reason]} /> },
  { key: 'actor', header: 'Par', minWidth: 200, render: (event) => <AdminCell title={event.actor?.name ?? 'Système'} lines={[event.actor?.email]} /> },
  { key: 'entity', header: 'Élément', minWidth: 260, flex: 1.3, render: (event) => <AdminCell title={entityLabels[event.entityType] ?? event.entityType} lines={[event.entityId]} /> },
  { key: 'amount', header: 'Montant', minWidth: 130, align: 'right', render: (event) => event.amount === null ? '—' : formatMoney(event.amount, event.currency ?? 'XOF') },
];

export default function AdminAuditScreen() {
  const list = useAdminList<AdminAuditEvent>('audit', async (params) => (await adminApi.audit(params)).events);
  return <AdminListPage title="Journal" subtitle="Qui a fait quoi : retraits, remboursements, suspensions et modération." list={list} columns={columns} empty="Les actions de l’équipe apparaîtront ici." />;
}
