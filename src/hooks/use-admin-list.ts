import { useEffect, useState } from 'react';

import { useRemoteLoad } from '@/hooks/use-remote-load';
import { ADMIN_PAGE_SIZE, adminApi, type AdminListParams } from '@/utils/admin-api';

/** Liste d’administration : recherche, filtre et pagination faits par le serveur. */
export function useAdminList<T extends { id: string }>(name: string, fetchPage: (params: AdminListParams) => Promise<T[]>, initialStatus = 'all') {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(initialStatus);
  const [rows, setRows] = useState<T[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const key = `admin.${name}|${status}|${query}`;
  const [rowsKey, setRowsKey] = useState('');
  const { isLoading, error, reload } = useRemoteLoad(adminApi.enabled ? key : null, () => fetchPage({ search: query, status }), (page) => {
    setRows(page);
    setRowsKey(key);
    setHasMore(page.length === ADMIN_PAGE_SIZE);
  });

  async function loadMore() {
    setIsLoadingMore(true);
    setActionError(null);
    try {
      const page = await fetchPage({ search: query, status, offset: rows.length });
      setRows((current) => [...current, ...page.filter((row) => !current.some((item) => item.id === row.id))]);
      setHasMore(page.length === ADMIN_PAGE_SIZE);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Chargement impossible.');
    } finally {
      setIsLoadingMore(false);
    }
  }

  /** Lance une action sur une ligne puis affiche son nouvel état. */
  async function run(id: string, action: () => Promise<T>) {
    setBusyId(id);
    setActionError(null);
    try {
      const next = await action();
      setRows((current) => current.map((row) => row.id === id ? next : row));
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Action impossible.');
    } finally {
      setBusyId('');
    }
  }

  return {
    rows: rowsKey === key ? rows : [],
    search, setSearch, status, setStatus,
    isLoading, isLoadingMore, hasMore, loadMore,
    error: adminApi.enabled ? error : 'Aucune API configurée : l’administration a besoin du serveur.',
    actionError, busyId, reload, run,
  };
}
