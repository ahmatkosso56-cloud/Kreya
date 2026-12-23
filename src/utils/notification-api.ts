import type { KreyaNotification, NotificationPreferences } from '@/types/notification';
import { apiEnabled, apiRequest as request } from '@/utils/api-client';

export const notificationApi = {
  enabled: apiEnabled,
  async list() { return (await request<{ notifications: KreyaNotification[] }>('/v1/notifications')).notifications; },
  async create(notification: Omit<KreyaNotification, 'id' | 'createdAt' | 'read'>) {
    return (await request<{ notification: KreyaNotification }>('/v1/notifications', { method: 'POST', body: JSON.stringify(notification) })).notification;
  },
  action(action: 'read' | 'read_all' | 'delete', id?: string) {
    return request<{ success: true }>('/v1/notification-action', { method: 'POST', body: JSON.stringify({ action, id }) });
  },
  async getPreferences() { return (await request<{ preferences: NotificationPreferences }>('/v1/notification-preferences')).preferences; },
  async updatePreferences(preferences: NotificationPreferences) {
    return (await request<{ preferences: NotificationPreferences }>('/v1/notification-preferences', { method: 'PUT', body: JSON.stringify(preferences) })).preferences;
  },
  registerPushToken(token: string, platform: 'ios' | 'android') {
    return request<{ success: true }>('/v1/push-token', { method: 'POST', body: JSON.stringify({ token, platform }) });
  },
};
