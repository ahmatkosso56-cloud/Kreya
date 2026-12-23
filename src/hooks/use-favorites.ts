import { useCallback, useEffect } from 'react';

import { useStoredState } from '@/hooks/use-stored-state';
import { useSession } from '@/providers/session-provider';
import { favoriteApi } from '@/utils/favorite-api';

const EMPTY: string[] = [];
export function useFavorites() {
  const { user } = useSession();
  const [productIds, setProductIds] = useStoredState(`kreya.favorites.${user?.id ?? 'guest'}`, EMPTY);
  useEffect(() => {
    if (!favoriteApi.enabled || !user) return;
    let active = true;
    void favoriteApi.list().then((ids) => { if (active) setProductIds(ids); }).catch(() => undefined);
    return () => { active = false; };
  }, [setProductIds, user]);
  const toggle = useCallback(async (productId: string) => {
    const favorited = favoriteApi.enabled ? await favoriteApi.toggle(productId) : !productIds.includes(productId);
    setProductIds((current) => favorited ? [...new Set([...current, productId])] : current.filter((id) => id !== productId));
  }, [productIds, setProductIds]);
  return { productIds, toggle };
}
