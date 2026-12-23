import type { CreatorProduct, CreatorProductInput, ProductStatus } from '@/types/creator-product';
import { uploadCover, uploadProductFile } from '@/utils/cloud-upload';
import { apiEnabled, apiRequest as request } from '@/utils/api-client';

async function prepareAssets(input: CreatorProductInput): Promise<CreatorProductInput> {
  const [coverAsset, fileAsset] = await Promise.all([
    input.coverUri && !input.coverUri.startsWith('https://') ? uploadCover(input.coverUri) : null,
    input.attachment && !input.attachment.uri.startsWith('r2://') ? uploadProductFile(input.attachment) : null,
  ]);
  return {
    ...input,
    coverUri: coverAsset?.uri ?? input.coverUri,
    attachment: fileAsset ? { name: fileAsset.name, uri: fileAsset.uri, mimeType: fileAsset.mimeType, size: fileAsset.size, storageKey: fileAsset.storageKey } : input.attachment,
  };
}

export const productApi = {
  enabled: apiEnabled,
  listMine: async () => (await request<{ products: CreatorProduct[] }>('/v1/creator/products')).products,
  create: async (input: CreatorProductInput) => {
    const prepared = await prepareAssets(input);
    return (await request<{ product: CreatorProduct }>('/v1/products', { method: 'POST', body: JSON.stringify(prepared) })).product;
  },
  update: async (id: string, input: CreatorProductInput | { status: ProductStatus }) => {
    const prepared = 'title' in input ? await prepareAssets(input) : input;
    return (await request<{ product: CreatorProduct }>(`/v1/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(prepared) })).product;
  },
  remove: (id: string) => request<void>(`/v1/products/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
