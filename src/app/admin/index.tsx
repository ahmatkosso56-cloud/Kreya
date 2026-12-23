import { type Href, Link } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { AdminErrorState } from '@/components/admin/admin-error';
import { AdminLayout } from '@/components/admin/admin-layout';
import { AdminSectionHeader } from '@/components/admin/admin-section-header';
import { AdminSkeleton } from '@/components/admin/admin-skeleton';
import { adminColors } from '@/components/admin/admin-theme';
import { StatCard } from '@/components/admin/stat-card';
import { StatusBadge } from '@/components/admin/status-badge';
import { formatMoney } from '@/data/payment-countries';
import { useAdminDashboard } from '@/hooks/use-admin-dashboard';

const quickLinks = [
  { href: '/admin/withdrawals', label: 'Gérer les retraits', detail: 'Demandes des créateurs' },
  { href: '/admin/payments', label: 'Voir les paiements', detail: 'Statuts, remboursements' },
  { href: '/admin/reports', label: 'Modérer les signalements', detail: 'Contenus à examiner' },
  { href: '/admin/users', label: 'Utilisateurs', detail: 'Clients et créateurs' },
  { href: '/admin/creators', label: 'Créateurs', detail: 'Wallet, contenus, statut' },
  { href: '/admin/commissions', label: 'Commissions', detail: 'Brut, frais, net' },
];

export default function AdminDashboardScreen() {
  const { dashboard, isLoading, error, reload } = useAdminDashboard();

  const totalPublished = (dashboard?.publishedProducts ?? 0) + (dashboard?.publishedCourses ?? 0);

  return (
    <AdminLayout title="Vue d’ensemble">
      {isLoading ? <AdminSkeleton rows={4} /> : null}
      {error ? <AdminErrorState message={error} onRetry={reload} /> : null}

      {dashboard ? (
        <>
          <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
            <StatCard priority tone="warning" icon="W" title="Retraits en attente" value={formatMoney(dashboard.pendingWithdrawals.amount)} detail={`${dashboard.pendingWithdrawals.count} demande(s) à traiter`} />
            <StatCard priority={dashboard.payments.failed.count > 0} tone="danger" icon="!" title="Paiements échoués" value={formatMoney(dashboard.payments.failed.amount)} detail={`${dashboard.payments.failed.count} échec(s) à surveiller`} />
            <StatCard priority tone="success" icon="V" title="Volume des ventes" value={formatMoney(dashboard.totalSalesVolume)} detail={`${dashboard.payments.succeeded.count} paiements réussis`} />
            <StatCard priority tone="info" icon="₣" title="Commissions Kreya" value={formatMoney(dashboard.commissions.gross)} detail={`Net ${formatMoney(dashboard.commissions.net)} · frais ${formatMoney(dashboard.commissions.providerFees)}`} />
            <StatCard tone="success" icon="✓" title="Ventes réussies" value={formatMoney(dashboard.payments.succeeded.amount)} detail={`${dashboard.payments.succeeded.count} paiements confirmés`} />
            <StatCard tone="neutral" icon="C" title="Revenus créateurs" value={formatMoney(dashboard.creatorRevenue)} detail={`${formatMoney(dashboard.walletAvailable)} disponible dans les wallets`} />
            <StatCard tone="neutral" icon="U" title="Utilisateurs" value={String(dashboard.users)} detail={`${dashboard.creators} créateurs actifs`} />
            <StatCard tone="neutral" icon="P" title="Contenus publiés" value={String(totalPublished)} detail={`${dashboard.publishedProducts} produit${dashboard.publishedProducts > 1 ? 's' : ''} · ${dashboard.publishedCourses} formation${dashboard.publishedCourses > 1 ? 's' : ''}`} />
            <StatCard priority={dashboard.openReports > 0} tone="warning" icon="R" title="Signalements ouverts" value={String(dashboard.openReports)} detail="À traiter ou en examen" />
            <StatCard tone="warning" icon="…" title="Paiements en attente" value={formatMoney(dashboard.payments.pending.amount)} detail={`${dashboard.payments.pending.count} paiement(s) non confirmé(s)`} />
          </View>

          <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
            <View style={{ flexGrow: 1, flexBasis: 420, gap: 12 }}>
              <AdminSectionHeader title="Priorités opérationnelles" subtitle="Ce qui attend une décision." />
              <View style={{ borderRadius: 26, borderWidth: 1, borderColor: adminColors.border, backgroundColor: adminColors.white, overflow: 'hidden', boxShadow: adminColors.subtleShadow }}>
                <PriorityRow label="Retraits à traiter" value={`${dashboard.pendingWithdrawals.count} demande(s)`} tone={dashboard.pendingWithdrawals.count > 0 ? 'warning' : 'success'} />
                <PriorityRow label="Paiements échoués" value={`${dashboard.payments.failed.count} échec(s)`} tone={dashboard.payments.failed.count > 0 ? 'danger' : 'success'} />
                <PriorityRow label="Signalements ouverts" value={`${dashboard.openReports} dossier(s)`} tone={dashboard.openReports > 0 ? 'warning' : 'success'} />
                <PriorityRow label="Commission nette" value={formatMoney(dashboard.commissions.net)} tone="info" />
              </View>
            </View>

            <View style={{ flexGrow: 1, flexBasis: 420, gap: 12 }}>
              <AdminSectionHeader title="Accès rapides" subtitle="Les pages les plus utilisées." />
              <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
                {quickLinks.map((item) => <QuickLink key={item.href} {...item} />)}
              </View>
            </View>
          </View>
        </>
      ) : null}
    </AdminLayout>
  );
}

function PriorityRow({ label, value, tone }: { label: string; value: string; tone: 'success' | 'danger' | 'warning' | 'info' }) {
  return (
    <View style={{ padding: 16, borderBottomWidth: 1, borderBottomColor: adminColors.border, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
      <Text selectable style={{ color: adminColors.text, fontWeight: '900' }}>{label}</Text>
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <Text selectable style={{ color: adminColors.text, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{value}</Text>
        <StatusBadge label={tone === 'success' ? 'OK' : 'À suivre'} tone={tone} />
      </View>
    </View>
  );
}

function QuickLink({ href, label, detail }: { href: string; label: string; detail: string }) {
  return (
    <Link href={href as Href} asChild>
      <Pressable accessibilityRole="button" style={{ flexGrow: 1, flexBasis: 230, minHeight: 92, borderRadius: 22, backgroundColor: adminColors.white, borderWidth: 1, borderColor: adminColors.border, padding: 16, justifyContent: 'center', gap: 6, boxShadow: adminColors.subtleShadow }}>
        <Text style={{ color: adminColors.deep, fontSize: 16, fontWeight: '900' }}>{label}</Text>
        <Text style={{ color: adminColors.muted, lineHeight: 18 }}>{detail}</Text>
      </Pressable>
    </Link>
  );
}
