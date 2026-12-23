export type CreatorShopProfile = {
  userId: string;
  name: string;
  slug: string;
  bio: string;
  avatarUrl: string | null;
  websiteUrl: string | null;
  instagramUrl: string | null;
  whatsappUrl: string | null;
  verified: boolean;
};

export type CreatorShop = CreatorShopProfile & {
  products: { id: string; title: string; description: string; price: number; currency: string; coverUri: string | null }[];
  courses: { id: string; title: string; description: string; price: number; currency: string; moduleCount: number }[];
  groups: { id: string; name: string; description: string; memberCount: number; accent: string }[];
};
