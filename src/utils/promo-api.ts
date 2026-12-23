import { apiEnabled, apiRequest } from '@/utils/api-client';

export type PromoContentType = 'product' | 'course';

export type PromoCode = {
  id: string;
  code: string;
  percentOff: number;
  contentType: PromoContentType | null;
  contentId: string | null;
  contentTitle: string | null;
  maxUses: number | null;
  uses: number;
  expiresAt: string | null;
  active: boolean;
  status: 'active' | 'disabled' | 'expired' | 'exhausted';
  createdAt: string;
};

export type PromoCodeInput = {
  code: string;
  percentOff: number;
  contentType?: PromoContentType;
  contentId?: string;
  maxUses?: number;
  expiresAt?: string;
};

export type PromoQuote = { code: string; percentOff: number; originalAmount: number; amount: number; currency: string };

export const promoApi = {
  enabled: apiEnabled,
  list() { return apiRequest<{ promoCodes: PromoCode[] }>('/v1/creator/promo-codes').then((result) => result.promoCodes); },
  create(input: PromoCodeInput) {
    return apiRequest<{ promoCode: PromoCode }>('/v1/creator/promo-codes', { method: 'POST', body: JSON.stringify(input) }).then((result) => result.promoCode);
  },
  setActive(id: string, active: boolean) {
    return apiRequest<{ promoCode: PromoCode }>(`/v1/creator/promo-codes/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ active }) }).then((result) => result.promoCode);
  },
  check(input: { itemType: PromoContentType; itemId: string; code: string }) {
    return apiRequest<PromoQuote>('/v1/promo-codes/check', { method: 'POST', body: JSON.stringify(input) });
  },
};
