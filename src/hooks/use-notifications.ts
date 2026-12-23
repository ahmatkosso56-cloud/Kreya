import { useCallback, useEffect, useMemo } from 'react';

import { useStoredState } from '@/hooks/use-stored-state';
import { useSession } from '@/providers/session-provider';
import type { KreyaNotification, NotificationPreferences } from '@/types/notification';
import { cancelLocalReminder } from '@/utils/local-notifications';
import { notificationApi } from '@/utils/notification-api';

const initialNotifications: KreyaNotification[] = [{
  id: 'welcome-notifications',
  title: 'Bienvenue dans ton centre Kreya',
  body: 'Tes ventes, formations et communautés seront regroupées ici.',
  category: 'system',
  createdAt: new Date().toISOString(),
  read: false,
}];

const initialPreferences: NotificationPreferences = {
  courseReminders: true,
  communityActivity: true,
  sales: true,
  productNews: false,
};

export function useNotifications() {
  const { user } = useSession();
  const ownerKey = user?.id ?? 'guest';
  const [notifications, setNotifications] = useStoredState<KreyaNotification[]>(`kreya-notifications-v2-${ownerKey}`, initialNotifications);
  const [preferences, setPreferences] = useStoredState<NotificationPreferences>(`kreya-notification-preferences-v2-${ownerKey}`, initialPreferences);

  useEffect(() => {
    if (!user || !notificationApi.enabled) return;
    let active = true;
    void Promise.all([notificationApi.list(), notificationApi.getPreferences()])
      .then(([remoteNotifications, remotePreferences]) => {
        if (!active) return;
        setNotifications(remoteNotifications);
        setPreferences(remotePreferences);
      })
      .catch(() => { /* Le cache local reste disponible hors ligne. */ });
    return () => { active = false; };
  }, [setNotifications, setPreferences, user]);

  /** Recharge la liste depuis le serveur (en tirant l’écran vers le bas, ou en revenant dessus). */
  const refresh = useCallback(async () => {
    if (!user || !notificationApi.enabled) return;
    setNotifications(await notificationApi.list());
  }, [setNotifications, user]);

  const unreadCount = useMemo(() => notifications.filter((notification) => !notification.read).length, [notifications]);

  function addNotification(notification: Omit<KreyaNotification, 'id' | 'createdAt' | 'read'>) {
    const next: KreyaNotification = {
      ...notification,
      id: `notification-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      read: false,
    };
    setNotifications((current) => [next, ...current]);
    if (user && notificationApi.enabled) {
      void notificationApi.create(notification)
        .then(() => notificationApi.list())
        .then(setNotifications)
        .catch(() => { /* La notification optimiste reste dans le cache. */ });
    }
    return next;
  }

  function markAsRead(id: string) {
    setNotifications((current) => current.map((notification) => notification.id === id ? { ...notification, read: true } : notification));
    if (user && notificationApi.enabled) void notificationApi.action('read', id).catch(() => {});
  }

  function markAllAsRead() {
    setNotifications((current) => current.map((notification) => ({ ...notification, read: true })));
    if (user && notificationApi.enabled) void notificationApi.action('read_all').catch(() => {});
  }

  async function removeNotification(id: string) {
    const target = notifications.find((notification) => notification.id === id);
    await cancelLocalReminder(target?.systemId);
    setNotifications((current) => current.filter((notification) => notification.id !== id));
    if (user && notificationApi.enabled) await notificationApi.action('delete', id).catch(() => undefined);
  }

  function updatePreference(key: keyof NotificationPreferences, value: boolean) {
    const next = { ...preferences, [key]: value };
    setPreferences(next);
    if (user && notificationApi.enabled) void notificationApi.updatePreferences(next).catch(() => {});
  }

  return { notifications, preferences, unreadCount, refresh, addNotification, markAsRead, markAllAsRead, removeNotification, updatePreference };
}
