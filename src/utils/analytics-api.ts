import type { CatalogItemType } from '@/types/catalog';
import type { CreatorAnalytics } from '@/types/creator-analytics';
import { apiEnabled, apiRequest as request } from '@/utils/api-client';

export const analyticsApi = {
  enabled: apiEnabled,
  getCreatorAnalytics: () => request<CreatorAnalytics>('/v1/creator-analytics'),
  trackView: (type: CatalogItemType, itemId: string) => request<{ success: true }>('/v1/analytics-view', { method: 'POST', body: JSON.stringify({ type, itemId }) }),
};
