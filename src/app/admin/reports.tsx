import { Text, View } from 'react-native';

import { AdminButton } from '@/components/admin/admin-button';
import { AdminCell, AdminListPage } from '@/components/admin/admin-list-page';
import { confirmAdminAction } from '@/components/admin/confirm-dialog';
import type { AdminDataColumn } from '@/components/admin/data-table';
import { StatusBadge } from '@/components/admin/status-badge';
import { adminColors } from '@/components/admin/admin-theme';
import { badge, contentTypeLabels, reportBadges, reportReasonLabels } from '@/constants/admin-labels';
import { useAdminList } from '@/hooks/use-admin-list';
import { adminApi, type AdminReport } from '@/utils/admin-api';

const filters = [
  { value: 'all', label: 'Tous' },
  { value: 'pending', label: 'À traiter' },
  { value: 'reviewed', label: 'En examen' },
  { value: 'actioned', label: 'Contenu masqué' },
  { value: 'dismissed', label: 'Classés' },
];

export default function AdminReportsScreen() {
  const list = useAdminList<AdminReport>('reports', async (params) => (await adminApi.reports(params)).reports);
  const update = (report: AdminReport, action: 'review' | 'dismiss' | 'action') => void list.run(report.id, async () => (await adminApi.updateReport(report.id, { action })).report);

  const columns: AdminDataColumn<AdminReport>[] = [
    { key: 'target', header: 'Contenu signalé', minWidth: 260, flex: 1.5, render: (report) => <AdminCell title={report.targetTitle} lines={[`${contentTypeLabels[report.targetType] ?? report.targetType} de ${report.owner?.name ?? 'compte supprimé'}`, report.owner?.email]} /> },
    {
      key: 'reason', header: 'Motif', minWidth: 240, flex: 1.4, render: (report) => (
        <View style={{ gap: 5 }}>
          <AdminCell title={reportReasonLabels[report.reason] ?? report.reason} lines={[report.reportCount > 1 && `${report.reportCount} signalements en cours`]} />
          {report.details ? <Text selectable style={{ color: adminColors.text, lineHeight: 19 }}>{report.details}</Text> : null}
        </View>
      ),
    },
    { key: 'reporter', header: 'Signalé par', minWidth: 190, render: (report) => <AdminCell title={report.reporter.name} lines={[report.reporter.email, new Date(report.createdAt).toLocaleDateString('fr-FR')]} /> },
    { key: 'status', header: 'Statut', minWidth: 150, render: (report) => <StatusBadge {...badge(reportBadges, report.status)} /> },
    {
      key: 'actions', header: 'Actions', minWidth: 290, flex: 1.5,
      render: (report) => {
        const disabled = list.busyId === report.id;
        const isOpen = report.status === 'pending' || report.status === 'reviewed';
        return (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {report.status === 'pending' ? <AdminButton compact label="Examiner" disabled={disabled} onPress={() => update(report, 'review')} /> : null}
            {isOpen ? <AdminButton compact label="Classer" disabled={disabled} onPress={() => confirmAdminAction('Classer ce signalement ?', 'Le contenu reste visible.', () => update(report, 'dismiss'))} /> : null}
            {isOpen ? <AdminButton compact label="Masquer le contenu" variant="danger" disabled={disabled} onPress={() => confirmAdminAction(`Masquer « ${report.targetTitle} » ?`, 'Le contenu disparaît de Kreya et son auteur est prévenu.', () => update(report, 'action'))} /> : null}
            {report.status === 'actioned' ? <AdminButton compact label="Rendre visible" disabled={disabled} onPress={() => confirmAdminAction('Rendre ce contenu visible ?', 'Il réapparaît, sauf si un autre signalement l’a aussi masqué.', () => update(report, 'dismiss'))} /> : null}
          </View>
        );
      },
    },
  ];

  return <AdminListPage title="Signalements" subtitle="Contenus signalés par les utilisateurs, les plus urgents d’abord." list={list} columns={columns} filters={filters} empty="Aucun contenu n’a été signalé." />;
}
