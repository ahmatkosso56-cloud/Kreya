import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { AdminButton } from '@/components/admin/admin-button';
import { AdminErrorState } from '@/components/admin/admin-error';
import { AdminLayout } from '@/components/admin/admin-layout';
import { AdminSectionHeader } from '@/components/admin/admin-section-header';
import { AdminSkeleton } from '@/components/admin/admin-skeleton';
import { adminColors } from '@/components/admin/admin-theme';
import { confirmAdminAction } from '@/components/admin/confirm-dialog';
import { DataTable, type AdminDataColumn } from '@/components/admin/data-table';
import { EmptyState } from '@/components/admin/empty-state';
import { StatCard } from '@/components/admin/stat-card';
import { StatusBadge } from '@/components/admin/status-badge';
import { accountBadges, badge, contentBadges, contentTypeLabels, paymentBadges, reportBadges, reportReasonLabels, withdrawalBadges } from '@/constants/admin-labels';
import { withdrawalMethodLabels } from '@/constants/payment-labels';
import { formatMoney } from '@/data/payment-countries';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import type { WithdrawalRequest } from '@/types/payment';
import { adminApi, type AdminCreatorDetail } from '@/utils/admin-api';

type CreatorAction = 'verify' | 'unverify' | 'suspend' | 'reactivate';

const actionCopy: Record<CreatorAction, { title: string; message: string; done: string }> = {
  verify: { title: 'Vérifier', message: 'Sa boutique affichera le badge « Profil vérifié » et le créateur sera prévenu.', done: 'Badge vérifié ajouté.' },
  unverify: { title: 'Retirer le badge vérifié de', message: 'Le badge disparaît de sa boutique et le créateur reçoit une notification.', done: 'Badge vérifié retiré.' },
  suspend: { title: 'Suspendre', message: 'Le compte sera déconnecté partout et ne pourra plus se connecter.', done: 'Compte suspendu.' },
  reactivate: { title: 'Réactiver', message: 'Le compte pourra se reconnecter.', done: 'Compte réactivé.' },
};

const visibilityLabel = (row: AdminCreatorDetail['communities'][number]) =>
  row.visibility === 'premium' ? `Premium · ${formatMoney(row.price, row.currency)}` : row.visibility === 'private' ? 'Privée' : 'Publique';

/** 1 → « 1 live », 3 → « 3 lives ». */
const count = (value: number, one: string, many: string) => `${value} ${value > 1 ? many : one}`;

const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

export default function AdminCreatorDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [detail, setDetail] = useState<AdminCreatorDetail | null>(null);
  const [busy, setBusy] = useState<CreatorAction | null>(null);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const load = useRemoteLoad(adminApi.enabled && id ? `admin-creator.${id}` : null, () => adminApi.creatorDetail(id ?? ''), (data) => setDetail(data.detail));
  const error = adminApi.enabled ? load.error : 'API non configurée.';
  const creator = detail?.creator;

  function run(action: CreatorAction) {
    if (!creator) return;
    const copy = actionCopy[action];
    confirmAdminAction(`${copy.title} ${creator.name} ?`, copy.message, () => {
      setBusy(action); setNotice(null);
      adminApi.updateCreator(creator.id, { action })
        .then(({ creator: updated }) => { setDetail((current) => current && { ...current, creator: { ...current.creator, ...updated } }); setNotice({ text: copy.done, isError: false }); })
        .catch((caught: unknown) => setNotice({ text: caught instanceof Error ? caught.message : 'Action impossible.', isError: true }))
        .finally(() => setBusy(null));
    });
  }

  const contentColumns: AdminDataColumn<AdminCreatorDetail['contents'][number]>[] = [
    { key: 'title', header: 'Contenu', minWidth: 260, flex: 1.4, render: (row) => <TitleCell title={row.title} subtitle={contentTypeLabels[row.type] ?? row.type} /> },
    { key: 'status', header: 'Statut', minWidth: 130, render: (row) => <StatusBadge {...badge(contentBadges, row.status)} /> },
    { key: 'price', header: 'Prix', minWidth: 120, align: 'right', render: (row) => row.price ? formatMoney(row.price, row.currency) : 'Gratuit' },
    { key: 'sales', header: 'Ventes', minWidth: 120, align: 'right', render: (row) => String(row.salesCount) },
    { key: 'revenue', header: 'Volume', minWidth: 140, align: 'right', render: (row) => formatMoney(row.revenue, row.currency) },
  ];

  const communityColumns: AdminDataColumn<AdminCreatorDetail['communities'][number]>[] = [
    { key: 'name', header: 'Communauté', minWidth: 240, flex: 1.4, render: (row) => <TitleCell title={row.name} subtitle={visibilityLabel(row)} /> },
    {
      key: 'status', header: 'Statut', minWidth: 140, render: (row) => row.restricted
        ? <StatusBadge label="Masquée (modération)" tone="danger" />
        : <StatusBadge label={row.status === 'archived' ? 'Archivée' : 'Active'} tone={row.status === 'archived' ? 'neutral' : 'success'} />,
    },
    { key: 'members', header: 'Membres', minWidth: 110, align: 'right', render: (row) => String(row.memberCount) },
    { key: 'posts', header: 'Discussions', minWidth: 120, align: 'right', render: (row) => String(row.postCount) },
    { key: 'date', header: 'Créée le', minWidth: 130, render: (row) => day(row.createdAt) },
  ];

  const paymentColumns: AdminDataColumn<AdminCreatorDetail['payments'][number]>[] = [
    { key: 'item', header: 'Vente', minWidth: 260, flex: 1.4, render: (row) => <TitleCell title={row.itemTitle} subtitle={contentTypeLabels[row.itemType] ?? row.itemType} /> },
    { key: 'status', header: 'Statut', minWidth: 120, render: (row) => <StatusBadge {...badge(paymentBadges, row.status)} /> },
    { key: 'amount', header: 'Montant', minWidth: 140, align: 'right', render: (row) => formatMoney(row.amount, row.currency) },
    { key: 'creatorNet', header: 'Créateur', minWidth: 140, align: 'right', render: (row) => formatMoney(row.creatorNet, row.currency) },
    { key: 'date', header: 'Date', minWidth: 130, render: (row) => day(row.createdAt) },
  ];

  const withdrawalColumns: AdminDataColumn<AdminCreatorDetail['withdrawals'][number]>[] = [
    { key: 'method', header: 'Méthode', minWidth: 150, render: (row) => withdrawalMethodLabels[row.method as WithdrawalRequest['method']] ?? row.method },
    { key: 'status', header: 'Statut', minWidth: 120, render: (row) => <StatusBadge {...badge(withdrawalBadges, row.status)} /> },
    { key: 'amount', header: 'Montant', minWidth: 140, align: 'right', render: (row) => formatMoney(row.amount, row.currency) },
    { key: 'date', header: 'Demandé le', minWidth: 140, render: (row) => day(row.requestedAt) },
  ];

  return (
    <AdminLayout title="Fiche créateur">
      <View style={{ gap: 12 }}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
          <Text style={{ color: adminColors.primary, fontWeight: '900' }}>← Retour aux créateurs</Text>
        </Pressable>
        <View style={{ gap: 8 }}>
          <Text selectable style={{ color: adminColors.text, fontSize: 30, fontWeight: '900' }}>{creator?.shopName || creator?.name || 'Créateur'}</Text>
          {creator ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <StatusBadge {...badge(accountBadges, creator.status)} />
              {creator.verified ? <StatusBadge label={`Vérifié${creator.verifiedAt ? ` le ${day(creator.verifiedAt)}` : ''}`} tone="info" /> : <StatusBadge label="Non vérifié" tone="neutral" />}
              <Text selectable style={{ color: adminColors.muted }}>{creator.name} · inscrit le {day(creator.createdAt)}</Text>
            </View>
          ) : (
            <Text selectable style={{ color: adminColors.muted, lineHeight: 21 }}>Profil, boutique, contenus, communautés, ventes, wallet et retraits.</Text>
          )}
        </View>
        {creator ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {creator.slug ? <AdminButton label="Voir la boutique publique" onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: creator.slug } } as unknown as Href)} /> : null}
            {creator.verified
              ? <AdminButton label="Retirer le badge vérifié" disabled={busy !== null} onPress={() => run('unverify')} />
              : <AdminButton label="Vérifier le profil" variant="primary" disabled={busy !== null || creator.status !== 'active'} onPress={() => run('verify')} />}
            {creator.status === 'suspended'
              ? <AdminButton label="Réactiver le compte" disabled={busy !== null} onPress={() => run('reactivate')} />
              : creator.status === 'active' ? <AdminButton label="Suspendre le compte" variant="danger" disabled={busy !== null} onPress={() => run('suspend')} /> : null}
          </View>
        ) : null}
        {notice ? (
          <Text accessibilityRole={notice.isError ? 'alert' : undefined} accessibilityLiveRegion="polite" style={{ alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, overflow: 'hidden', backgroundColor: notice.isError ? adminColors.dangerSoft : adminColors.soft, color: notice.isError ? adminColors.danger : adminColors.text, fontWeight: '800' }}>
            {notice.text}
          </Text>
        ) : null}
      </View>

      {load.isLoading && !detail ? <AdminSkeleton rows={4} /> : null}
      {error && !detail ? <AdminErrorState message={error} onRetry={load.reload} /> : null}

      {detail && creator ? (
        <>
          <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
            <StatCard tone="success" icon="₣" title="Revenus créateur" value={formatMoney(creator.totalEarned)} detail={`${count(creator.salesCount, 'vente', 'ventes')} · ${formatMoney(creator.salesVolume)} encaissés`} />
            <StatCard tone="info" icon="W" title="Wallet disponible" value={formatMoney(creator.walletAvailable)} detail={`${formatMoney(creator.pendingBalance)} en attente · ${formatMoney(creator.pendingWithdrawalBalance)} en retrait`} />
            {creator.debtBalance > 0
              ? <StatCard tone="danger" priority icon="!" title="Dette" value={formatMoney(creator.debtBalance)} detail="Déduite des prochains gains (remboursements)" />
              : <StatCard tone="warning" icon="P" title="Retiré" value={formatMoney(creator.totalWithdrawn)} detail="Retraits marqués payés" />}
            <StatCard tone="neutral" icon="C" title="Contenus" value={String(detail.contents.length)} detail={[count(creator.productsCount, 'produit', 'produits'), count(creator.coursesCount, 'formation', 'formations'), count(creator.livesCount, 'live', 'lives'), count(detail.communities.length, 'communauté', 'communautés')].join(' · ')} />
          </View>

          <View style={{ borderRadius: 26, backgroundColor: adminColors.white, borderWidth: 1, borderColor: adminColors.border, padding: 18, gap: 10, boxShadow: adminColors.subtleShadow }}>
            <AdminSectionHeader title="Profil & boutique" subtitle={creator.email} />
            <InfoGrid rows={[
              ['Nom', creator.name],
              ['Boutique', creator.shopName || (creator.slug ? `/shop/${creator.slug}` : 'Non renseignée')],
              ['Pays', creator.country || 'Non renseigné'],
              ['Compte', badge(accountBadges, creator.status).label],
              ['Email', creator.emailVerified ? 'Vérifié' : 'Non vérifié'],
              ['Retirable maintenant', formatMoney(creator.maxWithdrawable)],
            ]} />
            {creator.bio ? <Text selectable style={{ color: adminColors.text, lineHeight: 21 }}>{creator.bio}</Text> : <Text selectable style={{ color: adminColors.muted }}>Pas encore de bio.</Text>}
          </View>

          <TableBlock title="Contenus" empty="Aucun contenu pour ce créateur.">
            {detail.contents.length ? <DataTable rows={detail.contents} columns={contentColumns} getRowKey={(row) => `${row.type}-${row.id}`} /> : null}
          </TableBlock>

          <TableBlock title="Communautés" empty="Aucune communauté pour ce créateur.">
            {detail.communities.length ? <DataTable rows={detail.communities} columns={communityColumns} getRowKey={(row) => row.id} /> : null}
          </TableBlock>

          <TableBlock title="Ventes récentes" empty="Aucune vente récente.">
            {detail.payments.length ? <DataTable rows={detail.payments} columns={paymentColumns} getRowKey={(row) => row.id} /> : null}
          </TableBlock>

          <TableBlock title="Retraits" empty="Aucune demande de retrait.">
            {detail.withdrawals.length ? <DataTable rows={detail.withdrawals} columns={withdrawalColumns} getRowKey={(row) => row.id} /> : null}
          </TableBlock>

          <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
            <RecentBlock title="Argent à venir" rows={detail.nextReleases.map((row) => `${formatMoney(row.amount, row.currency)} · ${row.itemTitle || 'Vente'} · retirable le ${day(row.availableAt)}`)} empty="Aucune vente en attente des 7 jours." />
            <RecentBlock title="Remboursements et dettes" rows={detail.refunds.map((row) => `${formatMoney(row.amount, row.currency)} · ${row.description || row.kind} · ${day(row.createdAt)}`)} empty="Aucun remboursement." />
          </View>

          <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
            <RecentBlock title="Signalements" rows={detail.reports.map((row) => `${badge(reportBadges, row.status).label} · ${reportReasonLabels[row.reason] ?? row.reason} · ${contentTypeLabels[row.targetType] ?? row.targetType} · ${day(row.createdAt)}`)} empty="Aucun signalement sur ses contenus ou messages." />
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
