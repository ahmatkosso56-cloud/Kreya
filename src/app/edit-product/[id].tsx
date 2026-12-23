import { router, useLocalSearchParams } from 'expo-router';

import { ProductForm } from '@/components/product-form';
import { LoadingView, StateMessage } from '@/components/state-message';
import { useCreatorProducts } from '@/hooks/use-creator-products';
import type { CreatorProductInput } from '@/types/creator-product';

export default function EditProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { products, isLoading, error, reload, updateProduct } = useCreatorProducts();
  const product = products.find((item) => item.id === id);

  if (!product && isLoading) return <LoadingView />;
  if (!product) return <StateMessage title="Produit introuvable" message={error ?? 'Il a peut-être été supprimé.'} actionLabel="Réessayer" onAction={reload} />;

  async function save(input: CreatorProductInput) {
    await updateProduct(product!.id, input);
    router.dismissTo('/creator-products');
  }

  return <ProductForm key={product.id} initialProduct={product} submitLabel="Enregistrer les modifications" onSave={save} />;
}
