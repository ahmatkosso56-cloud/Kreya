import { apiEnabled, apiRequest } from '@/utils/api-client';

export type ProductDownload = {
  url: string;
  expiresAt: string;
  fileName: string;
  mimeType: string | null;
  size: number | null;
};

export type LibraryProduct = {
  id: string;
  title: string;
  description: string;
  creatorName: string;
  price: number;
  currency: string;
  coverUri: string | null;
  grantedAt: string;
  source: string;
  paymentId: string | null;
};

export type LibraryCourse = {
  id: string;
  title: string;
  description: string;
  creatorName: string;
  price: number;
  currency: string;
  moduleCount: number;
  lessonCount: number;
  enrolledAt: string;
  source: string;
  paymentId: string | null;
};

export type LibraryPayload = {
  productIds: string[];
  products: LibraryProduct[];
  courses: LibraryCourse[];
};

export const libraryApi = {
  enabled: apiEnabled,
  async getLibrary(): Promise<LibraryPayload> {
    if (!apiEnabled) return { productIds: [], products: [], courses: [] };
    return apiRequest<LibraryPayload>('/v1/library');
  },
  async claimFreeProduct(productId: string) {
    if (!apiEnabled) return { productId, alreadyOwned: false };
    return apiRequest<{ productId: string; alreadyOwned: boolean }>('/v1/free-product-claim', { method: 'POST', body: JSON.stringify({ productId }) });
  },
  async createProductDownload(productId: string) {
    const { download } = await apiRequest<{ download?: ProductDownload }>(`/v1/product-downloads?id=${encodeURIComponent(productId)}`);
    if (!download?.url) throw new Error('Lien de téléchargement indisponible.');
    return download;
  },
};
