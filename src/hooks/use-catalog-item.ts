import { useState } from 'react';

import { useRemoteLoad } from '@/hooks/use-remote-load';
import type { CatalogItem, CatalogItemType } from '@/types/catalog';
import { demoCatalog } from '@/utils/catalog-card';
import { catalogApi } from '@/utils/catalog-api';

export function useCatalogItem(type: CatalogItemType, id?: string) {
  const [remoteItem, setRemoteItem] = useState<CatalogItem | null>(null);
  const state = useRemoteLoad(catalogApi.enabled && id ? `catalog.${type}.${id}` : null, () => catalogApi.getItem(type, id!), setRemoteItem);
  const item = catalogApi.enabled ? remoteItem : demoCatalog.find((entry) => entry.id === id && entry.itemType === type) ?? null;
  return { item: item?.id === id ? item : null, ...state };
}
