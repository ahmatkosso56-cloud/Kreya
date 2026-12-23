import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { router, type Href } from 'expo-router';
import type { Notification as ExpoNotification } from 'expo-notifications';
import { useEffect } from 'react';

import { PUSH_TOKEN_KEY, useSession } from '@/providers/session-provider';
import { notificationApi } from '@/utils/notification-api';
import { storage } from '@/utils/storage';

// Une notification déjà ouverte ne doit pas se rouvrir à chaque changement de session.
const openedNotifications = new Set<string>();

export function useNotificationObserver() {
  const { user } = useSession();
  const userId = user?.id;

  useEffect(() => {
    if (process.env.EXPO_OS === 'web') return;

    let active = true;
    let removeListener: (() => void) | undefined;

    void import('expo-notifications').then(async (Notifications) => {
      if (!active) return;
      Notifications.setNotificationHandler({
        handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
      });

      const openNotification = (notification: ExpoNotification) => {
        const { identifier } = notification.request;
        if (openedNotifications.has(identifier)) return;
        openedNotifications.add(identifier);
        const url = notification.request.content.data?.url;
        if (typeof url === 'string') router.push(url as Href);
      };
      const lastResponse = Notifications.getLastNotificationResponse();
      if (lastResponse?.notification) openNotification(lastResponse.notification);
      const subscription = Notifications.addNotificationResponseReceivedListener((response) => openNotification(response.notification));
      removeListener = () => subscription.remove();

      if (!userId || !notificationApi.enabled || !Device.isDevice) return;
      try {
        if (process.env.EXPO_OS === 'android') {
          await Notifications.setNotificationChannelAsync('kreya-reminders', {
            name: 'Kreya',
            importance: Notifications.AndroidImportance.DEFAULT,
          });
        }
        const current = await Notifications.getPermissionsAsync();
        const status = current.status === 'granted' ? current.status : (await Notifications.requestPermissionsAsync()).status;
        const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
        if (status !== 'granted' || !projectId) return;
        const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
        if (!active) return;
        await notificationApi.registerPushToken(token, process.env.EXPO_OS as 'ios' | 'android');
        storage.set(PUSH_TOKEN_KEY, token);
      } catch { /* L'application continue sans push si le service natif est indisponible. */ }
    });

    return () => { active = false; removeListener?.(); };
  }, [userId]);
}
