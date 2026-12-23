import type { CatalogItem, CatalogItemType, CatalogPage, CatalogSort } from '@/types/catalog';
import { apiEnabled, apiRequest as request } from '@/utils/api-client';

export type CatalogFilters = {
  query: string; type: 'all' | CatalogItemType; category: string; freeOnly: boolean; sort: CatalogSort;
};

export const catalogApi = {
  enabled: apiEnabled,
  search(filters: CatalogFilters, offset = 0, limit = 24, signal?: AbortSignal) {
    const params = new URLSearchParams({
      q: filters.query, type: filters.type, category: filters.category,
      free: String(filters.freeOnly), sort: filters.sort, offset: String(offset), limit: String(limit),
    });
    return request<CatalogPage>(`/v1/catalog?${params}`, { signal, auth: false });
  },
  async getItem(type: CatalogItemType, id: string) {
    const params = new URLSearchParams({ type, id });
    return (await request<{ item: CatalogItem }>(`/v1/catalog-item?${params}`, { auth: false })).item;
  },
  enrollFreeCourse(courseId: string) {
    return request<{ success: true }>('/v1/free-course-enrollment', { method: 'POST', body: JSON.stringify({ courseId }) });
  },
};
