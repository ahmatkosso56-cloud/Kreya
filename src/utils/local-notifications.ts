import type { Href } from 'expo-router';

export async function prepareLocalNotifications() {
  if (process.env.EXPO_OS === 'web') return false;

  const Notifications = await import('expo-notifications');
  if (process.env.EXPO_OS === 'android') {
    await Notifications.setNotificationChannelAsync('kreya-reminders', {
      name: 'Rappels Kreya',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 180, 120, 180],
      lightColor: '#F06A4F',
    });
  }

  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
  return permission.granted;
}

export async function scheduleLocalReminder(input: {
  title: string;
  body: string;
  date: Date;
  route?: Href;
}) {
  if (process.env.EXPO_OS === 'web') return undefined;

  const allowed = await prepareLocalNotifications();
  if (!allowed) throw new Error('permission-denied');

  const Notifications = await import('expo-notifications');
  return Notifications.scheduleNotificationAsync({
    content: {
      title: input.title,
      body: input.body,
      sound: 'default',
      data: input.route ? { url: input.route } : undefined,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: input.date,
      channelId: 'kreya-reminders',
    },
  });
}

export async function cancelLocalReminder(systemId?: string) {
  if (!systemId || process.env.EXPO_OS === 'web') return;
  const Notifications = await import('expo-notifications');
  await Notifications.cancelScheduledNotificationAsync(systemId);
}
