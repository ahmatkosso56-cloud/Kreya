import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useStoredState } from '@/hooks/use-stored-state';
import { useSession } from '@/providers/session-provider';
import type { CreatorProduct, CreatorProductInput } from '@/types/creator-product';
import { productApi } from '@/utils/product-api';

const EMPTY_PRODUCTS: CreatorProduct[] = [];

export function useCreatorProducts() {
  const { user } = useSession();
  const key = `kreya.creator-products.${user?.id ?? 'guest'}`;
  const [products, setProducts] = useStoredState(key, EMPTY_PRODUCTS);
  const remoteEnabled = productApi.enabled && user?.role === 'creator';
  const { isLoading, error, reload } = useRemoteLoad(remoteEnabled ? key : null, () => productApi.listMine(), setProducts);

  const replaceProduct = (next: CreatorProduct) => setProducts((current) => current.map((product) => product.id === next.id ? next : product));

  async function createProduct(input: CreatorProductInput) {
    const now = new Date().toISOString();
    const product: CreatorProduct = remoteEnabled
      ? await productApi.create(input)
      : { ...input, id: `product-${Date.now()}`, status: 'draft', createdAt: now, updatedAt: now };
    setProducts((current) => [product, ...current]);
    return product;
  }

  async function updateProduct(id: string, input: CreatorProductInput) {
    if (remoteEnabled) { replaceProduct(await productApi.update(id, input)); return; }
    setProducts((current) => current.map((product) => product.id === id ? { ...product, ...input, updatedAt: new Date().toISOString() } : product));
  }

  async function togglePublished(id: string) {
    const product = products.find((item) => item.id === id);
    if (!product) return;
    const status = product.status === 'published' ? 'draft' : 'published';
    replaceProduct(remoteEnabled ? await productApi.update(id, { status }) : { ...product, status, updatedAt: new Date().toISOString() });
  }

  async function removeProduct(id: string) {
    if (remoteEnabled) await productApi.remove(id);
    setProducts((current) => current.filter((product) => product.id !== id));
  }

  return { products, isLoading, error, reload, createProduct, updateProduct, togglePublished, removeProduct };
}
