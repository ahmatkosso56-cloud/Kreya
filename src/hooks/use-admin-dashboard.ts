import { useState } from 'react';

import { useRemoteLoad } from '@/hooks/use-remote-load';
import { adminApi, type AdminDashboard } from '@/utils/admin-api';

export function useAdminDashboard() {
  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const state = useRemoteLoad(adminApi.enabled ? 'admin.dashboard' : null, () => adminApi.dashboard(), setDashboard);
  return { dashboard, ...state, error: adminApi.enabled ? state.error : 'Aucune API configurée : l’administration a besoin du serveur.' };
}
