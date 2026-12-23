import { router } from 'expo-router';

import { ProductForm } from '@/components/product-form';
import { useCreatorProducts } from '@/hooks/use-creator-products';
import type { CreatorProductInput } from '@/types/creator-product';

export default function CreateProductScreen() {
  const { createProduct } = useCreatorProducts();

  async function save(input: CreatorProductInput) {
    await createProduct(input);
    router.dismissTo('/creator-products');
  }

  return <ProductForm submitLabel="Enregistrer le brouillon" onSave={save} />;
}
