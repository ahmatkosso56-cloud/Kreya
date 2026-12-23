import type { Href } from 'expo-router';

import { palette } from '@/constants/kreya-theme';
import { products as demoProducts, type Product } from '@/data/mock-products';
import { categoryLabel, productCategories } from '@/data/product-categories';
import type { CatalogItem } from '@/types/catalog';

export function toProductCard(item: CatalogItem): Product {
  const isCourse = item.itemType === 'course';
  return {
    id: item.id,
    title: item.title,
    creator: item.creatorName,
    category: isCourse ? 'Formation' : categoryLabel(item.category),
    price: item.price,
    currency: item.currency,
    rating: item.ratingAverage,
    students: item.popularity,
    accent: isCourse ? palette.green : palette.coral,
    softAccent: isCourse ? palette.greenSoft : '#FDE8DF',
    emoji: isCourse ? '▶' : '✦',
    description: item.description,
    coverUri: item.coverUri,
  };
}

export function catalogHref(item: Pick<CatalogItem, 'id' | 'itemType'>): Href {
  return item.itemType === 'course'
    ? { pathname: '/course-preview/[id]', params: { id: item.id } }
    : { pathname: '/product/[id]', params: { id: item.id } };
}

/** Catalogue d’exemple, utilisé seulement quand aucune API n’est configurée. */
export const demoCatalog: CatalogItem[] = demoProducts.map((product) => ({
  id: product.id,
  itemType: 'product',
  title: product.title,
  description: product.description,
  creatorName: product.creator,
  creatorSlug: null,
  category: productCategories.find((category) => category.label === product.category)?.id ?? 'business',
  price: product.price,
  currency: 'XOF',
  coverUri: product.coverUri ?? null,
  popularity: product.students,
  ratingAverage: product.rating,
  reviewCount: 0,
  moduleCount: 0,
  lessonCount: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
}));
