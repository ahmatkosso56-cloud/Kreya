import type { CreatorCustomer, CreatorTrophy } from '@/types/creator-insights';
import { apiEnabled, apiRequest } from '@/utils/api-client';

export const creatorInsightsApi = {
  enabled: apiEnabled,
  async customers() { return (await apiRequest<{ customers: CreatorCustomer[] }>('/v1/creator/customers')).customers; },
  async trophies() { return (await apiRequest<{ trophies: CreatorTrophy[] }>('/v1/creator/trophies')).trophies; },
};
