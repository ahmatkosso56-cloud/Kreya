import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { AdminErrorState } from '@/components/admin/admin-error';
import { AdminLayout } from '@/components/admin/admin-layout';
import { AdminSectionHeader } from '@/components/admin/admin-section-header';
import { AdminSkeleton } from '@/components/admin/admin-skeleton';
import { adminColors } from '@/components/admin/admin-theme';
import { DataTable, type AdminDataColumn } from '@/components/admin/data-table';
import { EmptyState } from '@/components/admin/empty-state';
import { StatCard } from '@/components/admin/stat-card';
import { formatMoney } from '@/data/payment-countries';
import { adminApi, type AdminCommissionBucket, type AdminCommissions } from '@/utils/admin-api';

type PeriodRow = AdminCommissionBucket & { period: string };
type CreatorRow = AdminCommissionBucket & { creatorId: string; creatorName: string; creatorEmail: string };
type ContentRow = AdminCommissionBucket & { contentType: string; contentId: string; title: string };
type TypeRow = AdminCommissionBucket & { contentType: string };

export default function AdminCommissionsScreen() {
  const [commissions, setCommissions] = useState<AdminCommissions | null>(null);
  const [error, setError] = useState(adminApi.enabled ? '' : 'API non configurée.');
  const [isLoading, setLoading] = useState(adminApi.enabled);

  async function load() {
    setLoading(true);
    setError('');
    try {
      setCommissions(await adminApi.commissions());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Commissions indisponibles.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!adminApi.enabled) return;
    void adminApi.commissions()
      .then(setCommissions)
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Commissions indisponibles.'))
      .finally(() => setLoading(false));
  }, []);

  const periodColumns: AdminDataColumn<PeriodRow>[] = [
    { key: 'period', header: 'Période', minWidth: 140, render: (row) => new Date(row.period).toLocaleDateString('fr-FR') },
    { key: 'processed', header: 'Traité', minWidth: 140, align: 'right', render: (row) => formatMoney(row.processed) },
    { key: 'creatorNet', header: 'Créateurs', minWidth: 140, align: 'right', render: (row) => formatMoney(row.creatorNet) },
    { key: 'gross', header: 'Kreya brut', minWidth: 140, align: 'right', render: (row) => formatMoney(row.gross) },
    { key: 'fees', header: 'Frais', minWidth: 120, align: 'right', render: (row) => formatMoney(row.providerFees) },
    { key: 'net', header: 'Kreya net', minWidth: 140, align: 'right', render: (row) => formatMoney(row.net) },
  ];

  const creatorColumns: AdminDataColumn<CreatorRow>[] = [
    { key: 'creator', header: 'Créateur', minWidth: 260, flex: 1.4, render: (row) => <TitleCell title={row.creatorName} subtitle={row.creatorEmail} /> },
    { key: 'processed', header: 'Traité', minWidth: 140, align: 'right', render: (row) => formatMoney(row.processed) },
    { key: 'creatorNet', header: 'Dû créateur', minWidth: 150, align: 'right', render: (row) => formatMoney(row.creatorNet) },
    { key: 'gross', header: 'Kreya brut', minWidth: 140, align: 'right', render: (row) => formatMoney(row.gross) },
    { key: 'net', header: 'Kreya net', minWidth: 140, align: 'right', render: (row) => formatMoney(row.net) },
  ];

  const contentColumns: AdminDataColumn<ContentRow>[] = [
    { key: 'content', header: 'Contenu', minWidth: 280, flex: 1.5, render: (row) => <TitleCell title={row.title} subtitle={labelType(row.contentType)} /> },
    { key: 'processed', header: 'Traité', minWidth: 140, align: 'right', render: (row) => formatMoney(row.processed) },
    { key: 'creatorNet', header: 'Créateurs', minWidth: 140, align: 'right', render: (row) => formatMoney(row.creatorNet) },
    { key: 'gross', header: 'Kreya brut', minWidth: 140, align: 'right', render: (row) => formatMoney(row.gross) },
    { key: 'net', header: 'Kreya net', minWidth: 140, align: 'right', render: (row) => formatMoney(row.net) },
  ];

  const typeColumns: AdminDataColumn<TypeRow>[] = [
    { key: 'type', header: 'Type', minWidth: 160, render: (row) => labelType(row.contentType) },
    { key: 'count', header: 'Ventes', minWidth: 110, align: 'right', render: (row) => String(row.count) },
    { key: 'processed', header: 'Traité', minWidth: 140, align: 'right', render: (row) => formatMoney(row.processed) },
    { key: 'creatorNet', header: 'Créateurs', minWidth: 140, align: 'right', render: (row) => formatMoney(row.creatorNet) },
    { key: 'net', header: 'Kreya net', minWidth: 140, align: 'right', render: (row) => formatMoney(row.net) },
  ];

  return (
    <AdminLayout title="Commissions">
      <View style={{ gap: 6 }}>
        <Text selectable style={{ color: adminColors.text, fontSize: 30, fontWeight: '900' }}>Commissions Kreya</Text>
        <Text selectable style={{ color: adminColors.muted, lineHeight: 21 }}>Règle appliquée : créateur 88%, Kreya brut 12%, frais prestataire supportés par Kreya.</Text>
      </View>

      {isLoading ? <AdminSkeleton rows={4} /> : null}
      {error ? <AdminErrorState message={error} onRetry={() => void load()} /> : null}

      {commissions ? (
        <>
          <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
            <StatCard priority tone="success" icon="V" title="Volume traité" value={formatMoney(commissions.summary.processed)} detail={`${commissions.summary.count} vente(s)`} />
            <StatCard tone="neutral" icon="C" title="Dû créateurs" value={formatMoney(commissions.summary.creatorNet)} detail="88% du montant payé" />
            <StatCard priority tone="info" icon="K" title="Kreya brut" value={formatMoney(commissions.summary.gross)} detail="12% du montant payé" />
            <StatCard tone="warning" icon="F" title="Frais prestataire" value={formatMoney(commissions.summary.providerFees)} detail="Supportés par Kreya" />
            <StatCard priority tone="success" icon="₣" title="Kreya net" value={formatMoney(commissions.summary.net)} detail="Brut moins frais prestataire" />
          </View>

          <TableSection title="Répartition par type" empty="Aucune commission par type.">
            {commissions.byType.length ? <DataTable rows={commissions.byType} columns={typeColumns} getRowKey={(row) => row.contentType} /> : null}
          </TableSection>

          <TableSection title="Évolution quotidienne" empty="Aucune commission journalière.">
            {commissions.byDay.length ? <DataTable rows={commissions.byDay.slice(0, 30)} columns={periodColumns} getRowKey={(row) => row.period} /> : null}
          </TableSection>

          <TableSection title="Évolution mensuelle" empty="Aucune commission mensuelle.">
            {commissions.byMonth.length ? <DataTable rows={commissions.byMonth} columns={periodColumns} getRowKey={(row) => row.period} /> : null}
          </TableSection>

          <TableSection title="Top créateurs" empty="Aucun créateur avec commission.">
            {commissions.byCreator.length ? <DataTable rows={commissions.byCreator} columns={creatorColumns} getRowKey={(row) => row.creatorId} /> : null}
          </TableSection>

          <TableSection title="Top contenus" empty="Les commissions apparaîtront après les premiers paiements confirmés.">
            {commissions.byContent.length ? <DataTable rows={commissions.byContent} columns={contentColumns} getRowKey={(row) => `${row.contentType}-${row.contentId}`} /> : null}
          </TableSection>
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

function TableSection({ title, empty, children }: { title: string; empty: string; children: React.ReactNode }) {
  const hasRows = Boolean(children);
  return (
    <View style={{ gap: 12 }}>
      <AdminSectionHeader title={title} />
      {children}
      {!hasRows ? <EmptyState title={title} message={empty} /> : null}
    </View>
  );
}

function labelType(type: string) {
  if (type === 'product') return 'Produits';
  if (type === 'course') return 'Formations';
  if (type === 'live') return 'Lives payants';
  if (type === 'replay') return 'Replays';
  return type;
}
