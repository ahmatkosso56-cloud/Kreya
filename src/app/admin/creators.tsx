import { router } from 'expo-router';
import { View } from 'react-native';

import { AdminButton } from '@/components/admin/admin-button';
import { AdminCell, AdminListPage } from '@/components/admin/admin-list-page';
import { confirmAdminAction } from '@/components/admin/confirm-dialog';
import type { AdminDataColumn } from '@/components/admin/data-table';
import { StatusBadge } from '@/components/admin/status-badge';
import { accountBadges, badge } from '@/constants/admin-labels';
import { formatMoney } from '@/data/payment-countries';
import { useAdminList } from '@/hooks/use-admin-list';
import { adminApi, type AdminCreator } from '@/utils/admin-api';

const filters = [
  { value: 'all', label: 'Tous' },
  { value: 'active', label: 'Actifs' },
  { value: 'verified', label: 'Vérifiés' },
  { value: 'suspended', label: 'Suspendus' },
];

export default function AdminCreatorsScreen() {
  const list = useAdminList<AdminCreator>('creators', async (params) => (await adminApi.creators(params)).creators);
  const update = (creator: AdminCreator, action: 'verify' | 'suspend' | 'reactivate') => void list.run(creator.id, async () => (await adminApi.updateCreator(creator.id, { action })).creator);

  const columns: AdminDataColumn<AdminCreator>[] = [
    { key: 'creator', header: 'Créateur', minWidth: 240, flex: 1.5, render: (creator) => <AdminCell title={creator.shopName || creator.name} lines={[creator.email, creator.slug && `/shop/${creator.slug}`]} /> },
    {
      key: 'status', header: 'Statut', minWidth: 130, render: (creator) => (
        <View style={{ gap: 6 }}>
          <StatusBadge {...badge(accountBadges, creator.status)} />
          {creator.verified ? <StatusBadge label="Vérifié" tone="info" /> : null}
        </View>
      ),
    },
    { key: 'sales', header: 'Ventes', minWidth: 140, align: 'right', render: (creator) => <AdminCell align="right" title={formatMoney(creator.salesVolume)} lines={[`${creator.salesCount} vente${creator.salesCount === 1 ? '' : 's'}`]} /> },
    { key: 'wallet', header: 'Wallet', minWidth: 160, align: 'right', render: (creator) => <AdminCell align="right" title={formatMoney(creator.walletAvailable)} lines={[creator.pendingWithdrawalBalance > 0 && `${formatMoney(creator.pendingWithdrawalBalance)} en retrait`]} /> },
    { key: 'contents', header: 'Contenus', minWidth: 130, render: (creator) => <AdminCell title={`${creator.productsCount + creator.coursesCount}`} lines={[`${creator.productsCount} produit(s)`, `${creator.coursesCount} formation(s)`]} /> },
    {
      key: 'actions', header: 'Actions', minWidth: 290, flex: 1.5,
      render: (creator) => {
        const disabled = list.busyId === creator.id;
        return (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <AdminButton compact label="Ouvrir" onPress={() => router.push({ pathname: '/admin/creators/[id]', params: { id: creator.id } })} />
            {!creator.verified ? <AdminButton compact label="Vérifier" disabled={disabled} onPress={() => confirmAdminAction(`Vérifier ${creator.name} ?`, 'Sa boutique affichera le badge « Profil vérifié ».', () => update(creator, 'verify'))} /> : null}
            {creator.status === 'suspended'
              ? <AdminButton compact label="Réactiver" disabled={disabled} onPress={() => confirmAdminAction(`Réactiver ${creator.name} ?`, 'Le compte pourra se reconnecter.', () => update(creator, 'reactivate'))} />
              : <AdminButton compact label="Suspendre" variant="danger" disabled={disabled} onPress={() => confirmAdminAction(`Suspendre ${creator.name} ?`, 'Le compte sera déconnecté partout et ne pourra plus se connecter.', () => update(creator, 'suspend'))} />}
          </View>
        );
      },
    },
  ];

  return <AdminListPage title="Créateurs" subtitle="Boutiques, ventes, wallets et vérification des profils." list={list} columns={columns} filters={filters} empty="Les créateurs inscrits apparaîtront ici." />;
}
