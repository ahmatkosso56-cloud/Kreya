import type { CatalogItemType } from '@/types/catalog';
import type { ReviewData } from '@/types/review';
import { apiRequest as request } from '@/utils/api-client';

const target = (type: CatalogItemType, itemId: string) => `type=${type}&itemId=${encodeURIComponent(itemId)}`;
export const reviewApi = {
  list: (type: CatalogItemType, itemId: string, signedIn: boolean) => request<ReviewData>(`/v1/reviews?${target(type, itemId)}`, { auth: signedIn }),
  save: (type: CatalogItemType, itemId: string, rating: number, comment: string) => request<{ success: true }>('/v1/reviews', { method: 'PUT', body: JSON.stringify({ type, itemId, rating, comment }) }),
  remove: (type: CatalogItemType, itemId: string) => request<void>(`/v1/reviews?${target(type, itemId)}`, { method: 'DELETE' }),
};
