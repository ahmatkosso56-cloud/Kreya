import { apiEnabled, apiRequest } from '@/utils/api-client';

export const favoriteApi = {
  enabled: apiEnabled,
  async list() { return (await apiRequest<{ productIds: string[] }>('/v1/favorites')).productIds; },
  async toggle(productId: string) { return (await apiRequest<{ favorited: boolean }>('/v1/favorites', { method: 'POST', body: JSON.stringify({ productId }) })).favorited; },
};
