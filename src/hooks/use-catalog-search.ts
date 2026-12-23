import { useEffect, useState } from 'react';

import type { CatalogItem } from '@/types/catalog';
import { demoCatalog } from '@/utils/catalog-card';
import { catalogApi, type CatalogFilters } from '@/utils/catalog-api';

const PAGE_SIZE = 24;

function searchDemo(filters: CatalogFilters) {
  const query = filters.query.trim().toLocaleLowerCase('fr');
  return demoCatalog
    .filter((item) => (filters.type === 'all' || item.itemType === filters.type)
      && (filters.category === 'all' || item.category === filters.category)
      && (!filters.freeOnly || item.price === 0)
      && (!query || `${item.title} ${item.description} ${item.creatorName}`.toLocaleLowerCase('fr').includes(query)))
    .sort((a, b) => filters.sort === 'price-asc' ? a.price - b.price : filters.sort === 'price-desc' ? b.price - a.price : b.popularity - a.popularity);
}

export function useCatalogSearch(filters: CatalogFilters) {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pagination, setPagination] = useState({ key: '', page: 0 });
  const [reload, setReload] = useState(0);
  const [isLoading, setIsLoading] = useState(catalogApi.enabled);
  const [error, setError] = useState<string | null>(null);
  const filterKey = `${filters.query}|${filters.type}|${filters.category}|${filters.freeOnly}|${filters.sort}`;

  const page = pagination.key === filterKey ? pagination.page : 0;

  useEffect(() => {
    if (!catalogApi.enabled) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      if (page === 0) setItems([]);
      setIsLoading(true); setError(null);
      void catalogApi.search(filters, page * PAGE_SIZE, PAGE_SIZE, controller.signal)
        .then((result) => {
          setItems((current) => page === 0 ? result.items : [...current, ...result.items]);
          setTotal(result.total);
        })
        .catch((caught) => {
          if (caught instanceof Error && caught.name === 'AbortError') return;
          setError(caught instanceof Error ? caught.message : 'Recherche indisponible.');
        })
        .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    }, page === 0 ? 300 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filterKey, filters, page, reload]);

  if (!catalogApi.enabled) {
    const demoItems = searchDemo(filters);
    return { items: demoItems, total: demoItems.length, isLoading: false, error: null, hasMore: false, loadMore: () => {}, retry: () => {} };
  }

  return {
    items, total, isLoading, error, hasMore: items.length < total,
    loadMore: () => setPagination({ key: filterKey, page: page + 1 }),
    retry: () => setReload((value) => value + 1),
  };
}
