import { useCallback, useEffect, useState } from 'react';

import { useSession } from '@/providers/session-provider';
import type { CreatorAnalytics } from '@/types/creator-analytics';
import { analyticsApi } from '@/utils/analytics-api';

export function useCreatorAnalytics() {
  const { user } = useSession();
  const [data, setData] = useState<CreatorAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(analyticsApi.enabled);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!analyticsApi.enabled || user?.role !== 'creator') return;
    setIsLoading(true); setError(null);
    try { setData(await analyticsApi.getCreatorAnalytics()); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Statistiques indisponibles.'); }
    finally { setIsLoading(false); }
  }, [user?.role]);

  useEffect(() => {
    if (!analyticsApi.enabled || user?.role !== 'creator') return;
    let active = true;
    void analyticsApi.getCreatorAnalytics()
      .then((next) => { if (active) { setData(next); setError(null); } })
      .catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Statistiques indisponibles.'); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [user?.role]);
  return { data, isLoading, error, refresh };
}
