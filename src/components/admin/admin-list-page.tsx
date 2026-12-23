import { Text, View } from 'react-native';

import { AdminButton } from '@/components/admin/admin-button';
import { AdminErrorState } from '@/components/admin/admin-error';
import { AdminLayout } from '@/components/admin/admin-layout';
import { AdminSkeleton } from '@/components/admin/admin-skeleton';
import { adminColors } from '@/components/admin/admin-theme';
import { DataTable, type AdminDataColumn } from '@/components/admin/data-table';
import { EmptyState } from '@/components/admin/empty-state';
import type { useAdminList } from '@/hooks/use-admin-list';

type ListState<T extends { id: string }> = ReturnType<typeof useAdminList<T>>;

export function AdminListPage<T extends { id: string }>({ title, subtitle, list, columns, filters, empty, children }: {
  title: string;
  subtitle: string;
  list: ListState<T>;
  columns: AdminDataColumn<T>[];
  filters?: { value: string; label: string }[];
  empty: string;
  children?: React.ReactNode;
}) {
  return (
    <AdminLayout title={title} search={list.search} onSearchChange={list.setSearch}>
      <Text selectable style={{ color: adminColors.muted, lineHeight: 21 }}>{subtitle}</Text>
      {children}
      {filters ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {filters.map((filter) => <AdminButton key={filter.value} compact label={filter.label} variant={list.status === filter.value ? 'primary' : 'secondary'} onPress={() => list.setStatus(filter.value)} />)}
        </View>
      ) : null}

      {list.actionError ? <Text selectable accessibilityRole="alert" style={{ padding: 14, borderRadius: 18, backgroundColor: adminColors.dangerSoft, color: adminColors.danger, fontWeight: '900', textAlign: 'center' }}>{list.actionError}</Text> : null}
      {list.error ? <AdminErrorState message={list.error} onRetry={list.reload} /> : null}
      {list.isLoading && !list.rows.length ? <AdminSkeleton rows={4} /> : null}
      {list.rows.length ? <DataTable rows={list.rows} columns={columns} getRowKey={(row) => row.id} /> : null}
      {!list.rows.length && !list.isLoading && !list.error ? <EmptyState title={list.search || list.status !== 'all' ? 'Aucun résultat' : 'Rien ici pour l’instant'} message={list.search || list.status !== 'all' ? 'Change la recherche ou le filtre.' : empty} /> : null}
      {list.hasMore ? <View style={{ alignSelf: 'center' }}><AdminButton label={list.isLoadingMore ? 'Chargement…' : 'Charger plus'} disabled={list.isLoadingMore} onPress={() => void list.loadMore()} /></View> : null}
    </AdminLayout>
  );
}

/** Texte principal et détails d’une cellule. */
export function AdminCell({ title, lines = [], align = 'left' }: { title: string; lines?: (string | null | undefined | false)[]; align?: 'left' | 'right' }) {
  return (
    <View style={{ gap: 4, alignItems: align === 'right' ? 'flex-end' : 'stretch' }}>
      <Text selectable style={{ color: adminColors.text, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{title}</Text>
      {lines.filter(Boolean).map((line, index) => <Text selectable key={index} style={{ color: adminColors.muted, fontSize: 12 }}>{line}</Text>)}
    </View>
  );
}
