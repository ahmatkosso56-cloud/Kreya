import type { Href } from 'expo-router';

export type NotificationCategory = 'course' | 'community' | 'sale' | 'reminder' | 'system';

export type KreyaNotification = {
  id: string;
  title: string;
  body: string;
  category: NotificationCategory;
  createdAt: string;
  read: boolean;
  route?: Href;
  scheduledFor?: string;
  systemId?: string;
};

export type NotificationPreferences = {
  courseReminders: boolean;
  communityActivity: boolean;
  sales: boolean;
  productNews: boolean;
};
