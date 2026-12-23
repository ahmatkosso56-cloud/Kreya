import { View } from 'react-native';

import { AdminButton } from '@/components/admin/admin-button';
import { AdminCell, AdminListPage } from '@/components/admin/admin-list-page';
import { confirmAdminAction } from '@/components/admin/confirm-dialog';
import type { AdminDataColumn } from '@/components/admin/data-table';
import { StatusBadge } from '@/components/admin/status-badge';
import { badge, contentBadges } from '@/constants/admin-labels';
import { formatMoney } from '@/data/payment-countries';
import { useAdminList } from '@/hooks/use-admin-list';
import { adminApi, type AdminContent } from '@/utils/admin-api';

const filters = [
  { value: 'all', label: 'Tous' },
  { value: 'published', label: 'En vente' },
  { value: 'draft', label: 'Brouillons' },
  { value: 'archived', label: 'Archivés' },
];

/** Produits et formations partagent le même contrôle. */
export function AdminContentScreen({ kind }: { kind: 'product' | 'course' }) {
  const isCourse = kind === 'course';
  const list = useAdminList<AdminContent>(kind, async (params) => isCourse ? (await adminApi.courses(params)).courses : (await adminApi.products(params)).products);

  const update = (content: AdminContent, action: 'publish' | 'archive' | 'reactivate') => void list.run(content.id, async () =>
    isCourse ? (await adminApi.updateCourse(content.id, { action })).course : (await adminApi.updateProduct(content.id, { action })).product);

  const columns: AdminDataColumn<AdminContent>[] = [
    { key: 'title', header: isCourse ? 'Formation' : 'Produit', minWidth: 260, flex: 1.6, render: (item) => <AdminCell title={item.title} lines={[item.creator.name, item.creator.email]} /> },
    {
      key: 'status', header: 'Statut', minWidth: 150, render: (item) => (
        <View style={{ gap: 6 }}>
          <StatusBadge {...badge(contentBadges, item.status)} />
          {item.restricted ? <StatusBadge label="Masqué (signalé)" tone="danger" /> : null}
        </View>
      ),
    },
    { key: 'price', header: 'Prix', minWidth: 120, align: 'right', render: (item) => item.price > 0 ? formatMoney(item.price, item.currency) : 'Gratuit' },
    {
      key: 'sales', header: 'Ventes', minWidth: 150, align: 'right',
      render: (item) => <AdminCell align="right" title={formatMoney(item.revenue, item.currency)} lines={[`${item.salesCount} vente${item.salesCount === 1 ? '' : 's'}`, isCourse && `${item.enrollmentsCount ?? 0} inscrit${item.enrollmentsCount === 1 ? '' : 's'}`]} />,
    },
    { key: 'created', header: 'Créé le', minWidth: 110, render: (item) => new Date(item.createdAt).toLocaleDateString('fr-FR') },
    {
      key: 'actions', header: 'Action', minWidth: 170,
      render: (item) => item.status === 'published'
        ? <AdminButton compact label="Retirer de la vente" variant="danger" disabled={list.busyId === item.id} onPress={() => confirmAdminAction(`Retirer « ${item.title} » de la vente ?`, 'Les clients qui l’ont déjà acheté gardent leur accès.', () => update(item, 'archive'))} />
        : <AdminButton compact label={item.status === 'archived' ? 'Remettre en vente' : 'Publier'} disabled={list.busyId === item.id} onPress={() => confirmAdminAction(`Mettre « ${item.title} » en vente ?`, 'Le contenu sera visible dans le catalogue.', () => update(item, item.status === 'archived' ? 'reactivate' : 'publish'))} />,
    },
  ];

  return (
    <AdminListPage
      title={isCourse ? 'Formations' : 'Produits'}
      subtitle={isCourse ? 'Toutes les formations, leurs inscrits et leurs ventes.' : 'Tous les produits numériques et leurs ventes.'}
      list={list}
      columns={columns}
      filters={filters}
      empty={isCourse ? 'Les formations des créateurs apparaîtront ici.' : 'Les produits des créateurs apparaîtront ici.'}
    />
  );
}
