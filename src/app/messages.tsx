import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { LoadingView, StateMessage } from '@/components/state-message';
import { Avatar } from '@/components/ui/avatar';
import { Pill } from '@/components/ui/pill';
import { layout, palette } from '@/constants/kreya-theme';
import { useNow } from '@/hooks/use-now';
import { useSession } from '@/providers/session-provider';
import type { ConversationSummary } from '@/types/message';
import { messageApi } from '@/utils/message-api';
import { relativeTime } from '@/utils/relative-time';

/** Boîte de réception des messages privés. */
export default function MessagesScreen() {
  const { user } = useSession();
  const now = useNow();
  const [conversations, setConversations] = useState<ConversationSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const inbox = await messageApi.inbox();
      setConversations(inbox.conversations);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Messages indisponibles.');
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (!conversations && error) return <StateMessage icon="✉" title="Messages indisponibles" message={error} actionLabel="Réessayer" onAction={() => void load()} />;
  if (!conversations) return <LoadingView />;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => { setIsRefreshing(true); void load().finally(() => setIsRefreshing(false)); }} />}
      contentContainerStyle={{ padding: layout.pagePadding, gap: 14, paddingBottom: 40, width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center' }}>
      <View style={{ gap: 4 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 27, fontWeight: '900' }}>Messages</Text>
        <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Tes conversations privées avec les créateurs et les membres de tes communautés.</Text>
      </View>
      {conversations.length ? (
        <View style={{ borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, overflow: 'hidden' }}>
          {conversations.map((conversation, index) => {
            const unread = conversation.unreadCount > 0;
            const last = conversation.lastMessage;
            const mine = last?.senderId === user?.id;
            return (
              <Pressable key={conversation.id} accessibilityRole="button" accessibilityLabel={`Conversation avec ${conversation.other.name}${unread ? `, ${conversation.unreadCount} non lus` : ''}`}
                onPress={() => router.push({ pathname: '/conversation/[id]', params: { id: conversation.id } } as unknown as Href)}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderTopWidth: index ? 1 : 0, borderTopColor: palette.line, backgroundColor: pressed ? palette.sand : unread ? '#FFF8F5' : palette.white })}>
                <Avatar name={conversation.other.name} size={48} />
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text numberOfLines={1} style={{ flexShrink: 1, color: palette.ink, fontSize: 15, fontWeight: '900' }}>{conversation.other.name}</Text>
                    {conversation.other.role === 'creator' ? <Pill label="CRÉATEUR" tone="green" /> : null}
                    <View style={{ flex: 1 }} />
                    <Text style={{ color: unread ? palette.coral : palette.muted, fontSize: 11, fontWeight: unread ? '900' : '600' }}>{relativeTime(conversation.lastMessageAt, now)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text numberOfLines={1} style={{ flex: 1, color: unread ? palette.ink : palette.muted, fontSize: 14, fontWeight: unread ? '800' : '500' }}>
                      {last ? `${mine ? 'Toi : ' : ''}${last.content}` : 'Pas encore de message'}
                    </Text>
                    {unread ? (
                      <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.coral }}>
                        <Text style={{ color: palette.white, fontSize: 11, fontWeight: '900' }}>{conversation.unreadCount}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={{ padding: 26, gap: 10, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, alignItems: 'center' }}>
          <Text style={{ fontSize: 34 }}>✉</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900', textAlign: 'center' }}>Pas encore de conversation</Text>
          <Text selectable style={{ color: palette.muted, lineHeight: 21, textAlign: 'center' }}>
            Écris à un créateur depuis sa boutique, ou à un membre depuis l’onglet « Membres » d’une communauté.
          </Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/communities' as Href)} style={{ marginTop: 4, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 99, backgroundColor: palette.green }}>
            <Text style={{ color: palette.white, fontWeight: '900' }}>Voir les communautés</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}
