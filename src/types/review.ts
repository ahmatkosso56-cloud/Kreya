import type { CatalogItemType } from '@/types/catalog';

export type Review = {
  id: string;
  itemType: CatalogItemType;
  itemId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
  isMine: boolean;
};

export type ReviewData = {
  reviews: Review[];
  average: number;
  count: number;
  canReview: boolean;
  myReview: Review | null;
};
