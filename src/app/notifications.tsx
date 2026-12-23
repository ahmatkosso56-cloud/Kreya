import { Link, router, type Href } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import { useNotifications } from '@/hooks/use-notifications';
import type { NotificationCategory } from '@/types/notification';

const categoryStyle: Record<NotificationCategory, { icon: string; color: string; background: string }> = {
  course: { icon: '▶', color: palette.green, background: palette.greenSoft },
  community: { icon: '#', color: palette.coral, background: palette.peach },
  sale: { icon: '₣', color: palette.blue, background: palette.blueSoft },
  reminder: { icon: '◷', color: '#6757B8', background: '#EEEAFE' },
  system: { icon: 'K', color: palette.green, background: palette.sand },
};

export default function NotificationsScreen() {
  const { notifications, unreadCount, markAsRead, markAllAsRead, removeNotification } = useNotifications();

  function openNotification(id: string, route?: Href) {
    markAsRead(id);
    if (route) router.push(route);
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, paddingBottom: 44, gap: 18 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Link href={'/schedule-reminder' as Href} asChild>
          <Pressable style={{ flex: 1, padding: 15, borderRadius: 18, backgroundColor: palette.coral }}>
            <Text selectable style={{ color: palette.white, textAlign: 'center', fontWeight: '900' }}>
              + Programmer un rappel
            </Text>
          </Pressable>
        </Link>
        <Link href={'/notification-settings' as Href} asChild>
          <Pressable style={{ padding: 15, borderRadius: 18, backgroundColor: palette.sand }}>
            <Text selectable style={{ color: palette.green, fontWeight: '900' }}>Réglages</Text>
          </Pressable>
        </Link>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text selectable style={{ color: palette.muted, fontSize: 13, fontWeight: '800' }}>
          {unreadCount} non lue{unreadCount === 1 ? '' : 's'}
        </Text>
        {unreadCount > 0 ? (
          <Pressable onPress={markAllAsRead}>
            <Text selectable style={{ color: palette.blue, fontSize: 13, fontWeight: '900' }}>
              Tout marquer comme lu
            </Text>
          </Pressable>
        ) : null}
      </View>

      {notifications.length === 0 ? (
        <View style={{ padding: 28, borderRadius: 24, backgroundColor: palette.white, alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 28 }}>◷</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>Tout est calme</Text>
          <Text selectable style={{ color: palette.muted, textAlign: 'center' }}>
            Tes prochaines alertes et rappels apparaîtront ici.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {notifications.map((notification) => {
            const appearance = categoryStyle[notification.category];
            return (
              <Pressable
                key={notification.id}
                onPress={() => openNotification(notification.id, notification.route)}
                onLongPress={() => void removeNotification(notification.id)}
                style={{
                  padding: 16,
                  borderRadius: 22,
                  borderCurve: 'continuous',
                  backgroundColor: notification.read ? palette.white : appearance.background,
                  borderWidth: 1,
                  borderColor: notification.read ? palette.line : appearance.background,
                  flexDirection: 'row',
                  gap: 13,
                }}>
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 14,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: palette.white,
                  }}>
                  <Text style={{ color: appearance.color, fontSize: 17, fontWeight: '900' }}>{appearance.icon}</Text>
                </View>
                <View style={{ flex: 1, gap: 5 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text selectable style={{ flex: 1, color: palette.ink, fontSize: 15, fontWeight: '900' }}>
                      {notification.title}
                    </Text>
                    {!notification.read ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: palette.coral }} /> : null}
                  </View>
                  <Text selectable style={{ color: palette.muted, fontSize: 13, lineHeight: 18 }}>
                    {notification.body}
                  </Text>
                  <Text selectable style={{ color: appearance.color, fontSize: 11, fontWeight: '800' }}>
                    {notification.scheduledFor
                      ? `Prévu ${new Date(notification.scheduledFor).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}`
                      : new Date(notification.createdAt).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}
                  </Text>
                </View>
              </Pressable>
            );
          })}
          <Text selectable style={{ color: palette.muted, fontSize: 11, textAlign: 'center' }}>
            Maintiens une notification pour la supprimer.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}
