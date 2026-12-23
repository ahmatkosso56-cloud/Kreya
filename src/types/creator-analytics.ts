import type { CatalogItemType } from '@/types/catalog';

export type AnalyticsSummary = {
  views30d: number;
  viewsPrevious30d: number;
  acquisitions30d: number;
  customers: number;
  conversionRate: number;
  revenue30d: number;
  publishedCount: number;
  averageRating: number;
  reviewCount: number;
  favorites: number;
  enrollments: number;
};

export type CreatorAnalytics = {
  summary: AnalyticsSummary;
  dailyViews: { date: string; count: number }[];
  topContent: { id: string; itemType: CatalogItemType; title: string; views: number; acquisitions: number; rating: number }[];
  recentActivity: { id: string; itemType: CatalogItemType; title: string; customerName: string; amount: number; createdAt: string }[];
};
