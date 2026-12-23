import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { AdminErrorState } from '@/components/admin/admin-error';
import { AdminLayout } from '@/components/admin/admin-layout';
import { AdminSectionHeader } from '@/components/admin/admin-section-header';
import { AdminSkeleton } from '@/components/admin/admin-skeleton';
import { adminColors } from '@/components/admin/admin-theme';
import { DataTable, type AdminDataColumn } from '@/components/admin/data-table';
import { EmptyState } from '@/components/admin/empty-state';
import { StatCard } from '@/components/admin/stat-card';
import { StatusBadge } from '@/components/admin/status-badge';
import { accountBadges, badge, contentBadges, contentTypeLabels, paymentBadges, reportBadges, reportReasonLabels, withdrawalBadges } from '@/constants/admin-labels';
import { withdrawalMethodLabels } from '@/constants/payment-labels';
import { formatMoney } from '@/data/payment-countries';
import type { WithdrawalRequest } from '@/types/payment';
import { adminApi, type AdminCreatorDetail } from '@/utils/admin-api';

export default function AdminCreatorDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [detail, setDetail] = useState<AdminCreatorDetail | null>(null);
  const [error, setError] = useState(adminApi.enabled ? '' : 'API non configurée.');
  const [isLoading, setLoading] = useState(adminApi.enabled);

  async function load() {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const data = await adminApi.creatorDetail(id);
      setDetail(data.detail);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Détail créateur indisponible.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!adminApi.enabled || !id) return;
    void adminApi.creatorDetail(id)
      .then((data) => setDetail(data.detail))
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Détail créateur indisponible.'))
      .finally(() => setLoading(false));
  }, [id]);

  const contentColumns: AdminDataColumn<AdminCreatorDetail['contents'][number]>[] = [
    { key: 'title', header: 'Contenu', minWidth: 260, flex: 1.4, render: (row) => <TitleCell title={row.title} subtitle={contentTypeLabels[row.type] ?? row.type} /> },
    { key: 'status', header: 'Statut', minWidth: 130, render: (row) => <StatusBadge {...badge(contentBadges, row.status)} /> },
    { key: 'price', header: 'Prix', minWidth: 120, align: 'right', render: (row) => formatMoney(row.price, row.currency) },
    { key: 'sales', header: 'Ventes', minWidth: 120, align: 'right', render: (row) => String(row.salesCount) },
    { key: 'revenue', header: 'Volume', minWidth: 140, align: 'right', render: (row) => formatMoney(row.revenue, row.currency) },
  ];

  const paymentColumns: AdminDataColumn<AdminCreatorDetail['payments'][number]>[] = [
    { key: 'item', header: 'Vente', minWidth: 260, flex: 1.4, render: (row) => <TitleCell title={row.itemTitle} subtitle={contentTypeLabels[row.itemType] ?? row.itemType} /> },
    { key: 'status', header: 'Statut', minWidth: 120, render: (row) => <StatusBadge {...badge(paymentBadges, row.status)} /> },
    { key: 'amount', header: 'Montant', minWidth: 140, align: 'right', render: (row) => formatMoney(row.amount, row.currency) },
    { key: 'creatorNet', header: 'Créateur', minWidth: 140, align: 'right', render: (row) => formatMoney(row.creatorNet, row.currency) },
    { key: 'date', header: 'Date', minWidth: 130, render: (row) => new Date(row.createdAt).toLocaleDateString('fr-FR') },
  ];

  const withdrawalColumns: AdminDataColumn<AdminCreatorDetail['withdrawals'][number]>[] = [
    { key: 'method', header: 'Méthode', minWidth: 150, render: (row) => withdrawalMethodLabels[row.method as WithdrawalRequest['method']] ?? row.method },
    { key: 'status', header: 'Statut', minWidth: 120, render: (row) => <StatusBadge {...badge(withdrawalBadges, row.status)} /> },
    { key: 'amount', header: 'Montant', minWidth: 140, align: 'right', render: (row) => formatMoney(row.amount, row.currency) },
    { key: 'date', header: 'Demandé le', minWidth: 140, render: (row) => new Date(row.requestedAt).toLocaleDateString('fr-FR') },
  ];

  return (
    <AdminLayout title="Fiche créateur">
      <View style={{ gap: 12 }}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
          <Text style={{ color: adminColors.primary, fontWeight: '900' }}>← Retour aux créateurs</Text>
        </Pressable>
        <View style={{ gap: 6 }}>
          <Text selectable style={{ color: adminColors.text, fontSize: 30, fontWeight: '900' }}>{detail?.creator.shopName || detail?.creator.name || 'Créateur'}</Text>
          <Text selectable style={{ color: adminColors.muted, lineHeight: 21 }}>Profil, boutique, contenus, ventes, wallet, retraits et historique récent.</Text>
        </View>
      </View>

      {isLoading ? <AdminSkeleton rows={4} /> : null}
      {error ? <AdminErrorState message={error} onRetry={() => void load()} /> : null}

      {detail ? (
        <>
          <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
            <StatCard tone="success" icon="₣" title="Revenus créateur" value={formatMoney(detail.creator.totalEarned)} detail={`${detail.creator.salesCount} vente(s)`} />
            <StatCard tone="info" icon="W" title="Wallet disponible" value={formatMoney(detail.creator.walletAvailable)} detail={`${formatMoney(detail.creator.pendingWithdrawalBalance)} en cours de retrait`} />
            <StatCard tone="warning" icon="P" title="Retiré" value={formatMoney(detail.creator.totalWithdrawn)} detail="Retraits marqués payés" />
            <StatCard tone="neutral" icon="C" title="Contenus" value={String(detail.contents.length)} detail={`${detail.creator.productsCount} produits · ${detail.creator.coursesCount} formations`} />
          </View>

          <View style={{ borderRadius: 26, backgroundColor: adminColors.white, borderWidth: 1, borderColor: adminColors.border, padding: 18, gap: 10, boxShadow: adminColors.subtleShadow }}>
            <AdminSectionHeader title="Profil & boutique" subtitle={detail.creator.email} />
            <InfoGrid rows={[
              ['Nom', detail.creator.name],
              ['Boutique', detail.creator.shopName || detail.creator.slug || 'Non renseignée'],
              ['Pays', detail.creator.country || 'Non renseigné'],
              ['Compte', badge(accountBadges, detail.creator.status).label],
              ['Email', detail.creator.emailVerified ? 'Vérifié' : 'Non vérifié'],
              ['Profil créateur', detail.creator.verified ? 'Vérifié' : 'Non vérifié'],
            ]} />
          </View>

          <TableBlock title="Contenus" empty="Aucun contenu pour ce créateur.">
            {detail.contents.length ? <DataTable rows={detail.contents} columns={contentColumns} getRowKey={(row) => `${row.type}-${row.id}`} /> : null}
          </TableBlock>

          <TableBlock title="Ventes récentes" empty="Aucune vente récente.">
            {detail.payments.length ? <DataTable rows={detail.payments} columns={paymentColumns} getRowKey={(row) => row.id} /> : null}
          </TableBlock>

          <TableBlock title="Retraits" empty="Aucune demande de retrait.">
            {detail.withdrawals.length ? <DataTable rows={detail.withdrawals} columns={withdrawalColumns} getRowKey={(row) => row.id} /> : null}
          </TableBlock>

          <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
            <RecentBlock title="Signalements" rows={detail.reports.map((row) => `${badge(reportBadges, row.status).label} · ${reportReasonLabels[row.reason] ?? row.reason} · ${contentTypeLabels[row.targetType] ?? row.targetType}`)} empty="Aucun signalement." />
            <RecentBlock title="Historique wallet" rows={detail.activity.map((row) => `${formatMoney(row.amount, row.currency)} · ${row.description || row.kind}`)} empty="Aucune activité wallet." />
          </View>
        </>
      ) : null}
    </AdminLayout>
  );
}

function TitleCell({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text selectable numberOfLines={1} style={{ color: adminColors.text, fontWeight: '900' }}>{title}</Text>
      <Text selectable numberOfLines={1} style={{ color: adminColors.muted, fontSize: 12 }}>{subtitle}</Text>
    </View>
  );
}

function InfoGrid({ rows }: { rows: [string, string][] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {rows.map(([label, value]) => (
        <View key={label} style={{ flexGrow: 1, flexBasis: 180, padding: 12, borderRadius: 18, backgroundColor: adminColors.soft, gap: 4 }}>
          <Text selectable style={{ color: adminColors.muted, fontSize: 11, fontWeight: '900', textTransform: 'uppercase' }}>{label}</Text>
          <Text selectable style={{ color: adminColors.text, fontWeight: '900' }}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

function TableBlock({ title, empty, children }: { title: string; empty: string; children: React.ReactNode }) {
  const hasChildren = Boolean(children);
  return (
    <View style={{ gap: 12 }}>
      <AdminSectionHeader title={title} />
      {children}
      {!hasChildren ? <EmptyState title={title} message={empty} /> : null}
    </View>
  );
}

function RecentBlock({ title, rows, empty }: { title: string; rows: string[]; empty: string }) {
  return (
    <View style={{ flexGrow: 1, flexBasis: 360, gap: 12 }}>
      <AdminSectionHeader title={title} />
      <View style={{ borderRadius: 26, backgroundColor: adminColors.white, borderWidth: 1, borderColor: adminColors.border, overflow: 'hidden', boxShadow: adminColors.subtleShadow }}>
        {rows.length ? rows.slice(0, 8).map((row, index) => (
          <Text selectable key={`${row}-${index}`} style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: adminColors.border, color: adminColors.text, fontWeight: '800' }}>{row}</Text>
        )) : <Text selectable style={{ padding: 18, color: adminColors.muted, textAlign: 'center' }}>{empty}</Text>}
      </View>
    </View>
  );
}
