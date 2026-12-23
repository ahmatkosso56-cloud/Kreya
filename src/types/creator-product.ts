export type ProductStatus = 'draft' | 'published';

export type ProductAttachment = {
  name: string;
  uri: string;
  mimeType: string | null;
  size: number | null;
  storageKey?: string;
};

export type CreatorProduct = {
  id: string;
  title: string;
  description: string;
  category: string;
  price: number;
  isFree: boolean;
  status: ProductStatus;
  coverUri: string | null;
  attachment: ProductAttachment | null;
  createdAt: string;
  updatedAt: string;
};

export type CreatorProductInput = Pick<
  CreatorProduct,
  'title' | 'description' | 'category' | 'price' | 'isFree' | 'coverUri' | 'attachment'
>;
