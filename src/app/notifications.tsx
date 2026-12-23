import { Link, router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { layout, palette } from '@/constants/kreya-theme';
import { useNotifications } from '@/hooks/use-notifications';
import { useNow } from '@/hooks/use-now';
import type { KreyaNotification, NotificationCategory } from '@/types/notification';
import { relativeTime } from '@/utils/relative-time';

const categoryStyle: Record<NotificationCategory, { icon: string; color: string; background: string; label: string }> = {
  course: { icon: '▶', color: palette.green, background: palette.greenSoft, label: 'Formations' },
  community: { icon: '#', color: palette.coral, background: palette.peach, label: 'Communautés' },
  sale: { icon: '₣', color: palette.blue, background: palette.blueSoft, label: 'Ventes' },
  reminder: { icon: '◷', color: '#6757B8', background: '#EEEAFE', label: 'Rappels' },
  system: { icon: 'K', color: palette.green, background: palette.sand, label: 'Kreya' },
};

type Filter = 'all' | 'unread' | NotificationCategory;

const DAY = 86_400_000;

/** Aujourd’hui, Hier, Cette semaine, Plus tôt : comme dans les apps de messagerie. */
function dayGroup(iso: string, now: number) {
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const time = new Date(iso).getTime();
  if (time >= today.getTime()) return 'Aujourd’hui';
  if (time >= today.getTime() - DAY) return 'Hier';
  if (time >= today.getTime() - 6 * DAY) return 'Cette semaine';
  return 'Plus tôt';
}

export default function NotificationsScreen() {
  const { notifications, unreadCount, refresh, markAsRead, markAllAsRead, removeNotification } = useNotifications();
  const now = useNow();
  const [filter, setFilter] = useState<Filter>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Les nouvelles notifications arrivent quand on revient sur l’écran.
  useFocusEffect(useCallback(() => { void refresh().catch(() => undefined); }, [refresh]));

  async function pullToRefresh() {
    setIsRefreshing(true);
    try { await refresh(); } catch { /* Le cache reste affiché hors ligne. */ } finally { setIsRefreshing(false); }
  }

  function openNotification(notification: KreyaNotification) {
    markAsRead(notification.id);
    if (notification.route) router.push(notification.route);
  }

  const categories = (Object.keys(categoryStyle) as NotificationCategory[]).filter((category) => notifications.some((item) => item.category === category));
  const visible = notifications.filter((item) => filter === 'all' || (filter === 'unread' ? !item.read : item.category === filter));
  const groups = visible.reduce<{ label: string; items: KreyaNotification[] }[]>((result, item) => {
    const label = item.scheduledFor && new Date(item.scheduledFor).getTime() > now ? 'À venir' : dayGroup(item.createdAt, now);
    const group = result.find((entry) => entry.label === label);
    if (group) group.items.push(item); else result.push({ label, items: [item] });
    return result;
  }, []);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: layout.pagePadding, paddingBottom: 44, alignItems: 'center' }}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => void pullToRefresh()} />}
    >
      <View style={{ width: '100%', maxWidth: layout.maxWidth, gap: 16 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Link href={'/schedule-reminder' as Href} asChild>
            <Pressable accessibilityRole="button" style={{ flex: 1, padding: 15, borderRadius: 18, backgroundColor: palette.coral }}>
              <Text style={{ color: palette.white, textAlign: 'center', fontWeight: '900' }}>+ Programmer un rappel</Text>
            </Pressable>
          </Link>
          <Link href={'/notification-settings' as Href} asChild>
            <Pressable accessibilityRole="button" style={{ padding: 15, borderRadius: 18, backgroundColor: palette.sand }}>
              <Text style={{ color: palette.green, fontWeight: '900' }}>Réglages</Text>
            </Pressable>
          </Link>
        </View>

        {notifications.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
            <Chip label="Tout" active={filter === 'all'} onPress={() => setFilter('all')} />
            <Chip label={`Non lues${unreadCount ? ` · ${unreadCount}` : ''}`} active={filter === 'unread'} onPress={() => setFilter('unread')} />
            {categories.map((category) => <Chip key={category} label={categoryStyle[category].label} active={filter === category} onPress={() => setFilter(category)} />)}
          </ScrollView>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text selectable style={{ color: palette.muted, fontSize: 13, fontWeight: '800' }}>
            {unreadCount ? `${unreadCount} non lue${unreadCount === 1 ? '' : 's'}` : 'Tout est lu ✓'}
          </Text>
          {unreadCount > 0 ? (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={markAllAsRead}>
              <Text style={{ color: palette.blue, fontSize: 13, fontWeight: '900' }}>Tout marquer comme lu</Text>
            </Pressable>
          ) : null}
        </View>

        {!visible.length ? (
          <View style={{ padding: 28, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 28 }}>{filter === 'unread' ? '✓' : '◷'}</Text>
            <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>{filter === 'unread' ? 'Tu es à jour' : 'Tout est calme'}</Text>
            <Text selectable style={{ color: palette.muted, textAlign: 'center' }}>
              {filter === 'all' ? 'Tes ventes, réponses, mentions et rappels apparaîtront ici.' : 'Rien dans cette catégorie pour l’instant.'}
            </Text>
          </View>
        ) : null}

        {groups.map((group) => (
          <View key={group.label} style={{ gap: 10 }}>
            <Text selectable accessibilityRole="header" style={{ color: palette.muted, fontSize: 12, fontWeight: '900', letterSpacing: 0.4 }}>{group.label.toLocaleUpperCase('fr')}</Text>
            {group.items.map((notification) => (
              <NotificationRow key={notification.id} notification={notification} now={now} onOpen={() => openNotification(notification)} onRemove={() => void removeNotification(notification.id)} />
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function NotificationRow({ notification, now, onOpen, onRemove }: { notification: KreyaNotification; now: number; onOpen: () => void; onRemove: () => void }) {
  const appearance = categoryStyle[notification.category];
  const when = notification.scheduledFor
    ? `Prévu ${new Date(notification.scheduledFor).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}`
    : relativeTime(notification.createdAt, now);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', borderRadius: 22, backgroundColor: notification.read ? palette.white : appearance.background, borderWidth: 1, borderColor: notification.read ? palette.line : appearance.background }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${notification.read ? '' : 'Non lue. '}${notification.title}. ${notification.body}`}
        onPress={onOpen}
        onLongPress={onRemove}
        style={({ pressed }) => ({ flex: 1, flexDirection: 'row', gap: 13, padding: 15, paddingRight: 4, opacity: pressed ? 0.75 : 1 })}
      >
        <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.white }}>
          <Text style={{ color: appearance.color, fontSize: 17, fontWeight: '900' }}>{appearance.icon}</Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ flex: 1, color: palette.ink, fontSize: 15, lineHeight: 20, fontWeight: notification.read ? '800' : '900' }}>{notification.title}</Text>
            {!notification.read ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: palette.coral }} /> : null}
          </View>
          {notification.body ? <Text numberOfLines={3} style={{ color: palette.muted, fontSize: 13, lineHeight: 18 }}>{notification.body}</Text> : null}
          <Text style={{ color: appearance.color, fontSize: 11, fontWeight: '800' }}>{appearance.label} · {when}</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Supprimer la notification ${notification.title}`} hitSlop={6} onPress={onRemove} style={({ pressed }) => ({ padding: 14, opacity: pressed ? 0.5 : 1 })}>
        <Text style={{ color: palette.muted, fontSize: 15, fontWeight: '900' }}>✕</Text>
      </Pressable>
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={onPress} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, backgroundColor: active ? palette.ink : palette.white, borderWidth: 1, borderColor: active ? palette.ink : palette.line }}>
      <Text style={{ color: active ? palette.white : palette.ink, fontSize: 13, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}
