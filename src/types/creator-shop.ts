import type { LiveEvent } from '@/types/live';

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

/** Note moyenne et nombre d’avis d’un contenu. */
export type ShopRating = { average: number; count: number };

export type ShopProduct = { id: string; title: string; description: string; price: number; currency: string; coverUri: string | null; category: string; buyerCount: number; rating: ShopRating };
export type ShopCourse = { id: string; title: string; description: string; price: number; currency: string; moduleCount: number; lessonCount: number; studentCount: number; rating: ShopRating };
export type ShopGroup = { id: string; name: string; description: string; memberCount: number; postCount: number; accent: string; /** Prix de l’accès pour une communauté premium, 0 si elle est gratuite. */ price: number; currency: string };
export type ShopReview = { id: string; firstName: string; rating: number; comment: string; createdAt: string; itemTitle: string };

export type CreatorShop = CreatorShopProfile & {
  memberSince: string;
  stats: {
    /** Personnes différentes qui ont acheté un produit ou suivi une formation. */
    customers: number;
    /** Membres de ses communautés publiques, sans doublon. */
    communityMembers: number;
    rating: ShopRating;
  };
  products: ShopProduct[];
  courses: ShopCourse[];
  groups: ShopGroup[];
  /** Prochains lives publics (pas ceux réservés à une communauté). */
  lives: LiveEvent[];
  /** Derniers avis écrits par ses clients. */
  reviews: ShopReview[];
};
