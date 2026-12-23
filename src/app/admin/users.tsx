import { View } from 'react-native';

import { AdminButton } from '@/components/admin/admin-button';
import { AdminCell, AdminListPage } from '@/components/admin/admin-list-page';
import { confirmAdminAction } from '@/components/admin/confirm-dialog';
import type { AdminDataColumn } from '@/components/admin/data-table';
import { StatusBadge } from '@/components/admin/status-badge';
import { accountBadges, badge } from '@/constants/admin-labels';
import { useAdminList } from '@/hooks/use-admin-list';
import { adminApi, type AdminUser } from '@/utils/admin-api';

const roleLabels: Record<string, string> = { client: 'Apprenant', creator: 'Créateur' };
const filters = [
  { value: 'all', label: 'Tous' },
  { value: 'active', label: 'Actifs' },
  { value: 'suspended', label: 'Suspendus' },
];
const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`;

export default function AdminUsersScreen() {
  const list = useAdminList<AdminUser>('users', async (params) => (await adminApi.users(params)).users);
  const update = (user: AdminUser, action: 'suspend' | 'reactivate') => void list.run(user.id, async () => (await adminApi.updateUser(user.id, { action })).user);

  const columns: AdminDataColumn<AdminUser>[] = [
    { key: 'user', header: 'Compte', minWidth: 260, flex: 1.6, render: (user) => <AdminCell title={user.name} lines={[user.email, user.emailVerified ? null : 'E-mail non vérifié']} /> },
    { key: 'role', header: 'Rôle', minWidth: 120, render: (user) => <StatusBadge label={user.isAdmin ? 'Admin' : roleLabels[user.role] ?? user.role} tone={user.isAdmin ? 'info' : 'neutral'} /> },
    { key: 'status', header: 'Statut', minWidth: 120, render: (user) => <StatusBadge {...badge(accountBadges, user.status)} /> },
    { key: 'activity', header: 'Activité', minWidth: 190, render: (user) => <AdminCell title={plural(user.purchasesCount, 'achat')} lines={[`${plural(user.productsCount, 'produit')} · ${plural(user.coursesCount, 'formation')}`]} /> },
    { key: 'reports', header: 'Signalé', minWidth: 120, render: (user) => user.reportsReceived ? <StatusBadge label={`${user.reportsReceived} fois`} tone="warning" /> : 'Jamais' },
    { key: 'created', header: 'Inscrit le', minWidth: 110, render: (user) => new Date(user.createdAt).toLocaleDateString('fr-FR') },
    {
      key: 'actions', header: 'Action', minWidth: 140,
      render: (user) => user.isAdmin ? <View /> : user.status === 'suspended'
        ? <AdminButton compact label="Réactiver" disabled={list.busyId === user.id} onPress={() => confirmAdminAction(`Réactiver ${user.name} ?`, 'Le compte pourra se reconnecter.', () => update(user, 'reactivate'))} />
        : <AdminButton compact label="Suspendre" variant="danger" disabled={list.busyId === user.id} onPress={() => confirmAdminAction(`Suspendre ${user.name} ?`, 'Le compte sera déconnecté partout et ne pourra plus se connecter.', () => update(user, 'suspend'))} />,
    },
  ];

  return <AdminListPage title="Utilisateurs" subtitle="Comptes, activité et suspensions." list={list} columns={columns} filters={filters} empty="Les comptes apparaîtront ici." />;
}
