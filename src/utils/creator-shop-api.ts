import type { CreatorShop, CreatorShopProfile } from '@/types/creator-shop';
import { apiRequest } from '@/utils/api-client';

export const creatorShopApi = {
  async getMine() {
    return (await apiRequest<{ profile: CreatorShopProfile }>('/v1/creator/shop')).profile;
  },
  async update(profile: Omit<CreatorShopProfile, 'userId' | 'name' | 'verified'>) {
    return (await apiRequest<{ profile: CreatorShopProfile }>('/v1/creator/shop', { method: 'PUT', body: JSON.stringify(profile) })).profile;
  },
  async getPublic(slug: string) {
    return (await apiRequest<{ shop: CreatorShop }>(`/v1/shops/${encodeURIComponent(slug)}`, { auth: false })).shop;
  },
};
