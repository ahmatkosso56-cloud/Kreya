import { useState } from 'react';

import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useStoredState } from '@/hooks/use-stored-state';
import { useSession } from '@/providers/session-provider';
import { libraryApi, type LibraryPayload } from '@/utils/library-api';

const EMPTY_LIBRARY: string[] = [];

export function useLibrary() {
  const { user } = useSession();
  const key = `kreya.library.${user?.id ?? 'guest'}`;
  const [productIds, setProductIds] = useStoredState(key, EMPTY_LIBRARY);
  const [library, setLibrary] = useState<LibraryPayload | null>(null);
  const { isLoading, error, reload } = useRemoteLoad(libraryApi.enabled && user ? key : null, () => libraryApi.getLibrary(), (value) => {
    setLibrary(value);
    setProductIds(value.productIds);
  });

  async function claimFreeProduct(productId: string) {
    await libraryApi.claimFreeProduct(productId);
    setProductIds((current) => current.includes(productId) ? current : [...current, productId]);
  }

  return { productIds, library, isLoading, error, reload, claimFreeProduct };
}
