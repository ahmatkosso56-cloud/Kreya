export type CatalogItemType = 'product' | 'course';
export type CatalogSort = 'recent' | 'popular' | 'price-asc' | 'price-desc';

export type CatalogItem = {
  id: string;
  itemType: CatalogItemType;
  title: string;
  description: string;
  creatorName: string;
  creatorSlug: string | null;
  category: string;
  price: number;
  currency: string;
  coverUri: string | null;
  popularity: number;
  ratingAverage: number;
  reviewCount: number;
  moduleCount: number;
  lessonCount: number;
  createdAt: string;
};

export type CatalogPage = { items: CatalogItem[]; total: number; hasMore: boolean };

/** Recherche globale : créateurs, communautés et lives, en plus du catalogue. */
export type SearchCreator = { userId: string; name: string; slug: string; bio: string; avatarUrl: string | null; verified: boolean; contentCount: number };
export type SearchGroup = { id: string; name: string; description: string; accent: string; memberCount: number; ownerName: string; price: number; currency: string };
