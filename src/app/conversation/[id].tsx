import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { LoadingView, StateMessage } from '@/components/state-message';
import { Avatar } from '@/components/ui/avatar';
import { layout, palette } from '@/constants/kreya-theme';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { ConversationThread, DirectMessage } from '@/types/message';
import { confirmAction } from '@/utils/confirm';
import { messageApi } from '@/utils/message-api';

const dayLabel = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

/** Une conversation privée : bulles, « Vu », mise à jour toutes les 8 secondes. */
export default function ConversationScreen() {
  const params = useLocalSearchParams<{ id: string; userId?: string; name?: string }>();
  const { user } = useSession();
  const isNew = params.id === 'new';
  const [thread, setThread] = useState<ConversationThread | null>(null);
  const [older, setOlder] = useState<DirectMessage[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroller = useRef<ScrollView>(null);
  const loadedOnce = useRef(false);
  const { error: loadError, reload } = useRemoteLoad(!isNew && params.id ? `conversation.${params.id}` : null, () => messageApi.thread(params.id), (next: ConversationThread) => {
    setThread(next);
    if (!loadedOnce.current) { setHasOlder(next.hasMore); loadedOnce.current = true; }
  });

  // Les nouveaux messages arrivent tout seuls tant que la conversation est ouverte.
  useEffect(() => {
    if (isNew) return;
    const timer = setInterval(() => { if (AppState.currentState === 'active') reload(); }, 8_000);
    return () => clearInterval(timer);
  }, [isNew, reload]);

  const other = thread?.other ?? (isNew && params.userId ? { id: params.userId, name: params.name ?? 'Nouveau message', role: 'client' as const, shopSlug: null, active: true } : null);
  if (!other && loadError) return <StateMessage icon="✉" title="Conversation indisponible" message={loadError} actionLabel="Réessayer" onAction={reload} />;
  if (!other) return <LoadingView />;

  // Les messages plus anciens chargés à la main restent, même quand la fin du fil se met à jour.
  const recent = thread?.messages ?? [];
  const known = new Set(recent.map((message) => message.id));
  const messages = [...older.filter((message) => !known.has(message.id)), ...recent];
  const lastMine = [...messages].reverse().find((message) => message.senderId === user?.id);
  const seen = Boolean(lastMine && thread && Date.parse(thread.otherReadAt) >= Date.parse(lastMine.createdAt));
  const canReply = isNew || (thread?.canReply ?? false);

  async function loadOlder() {
    const first = messages[0];
    if (!first || !thread) return;
    try {
      const page = await messageApi.thread(thread.id, first.createdAt);
      setOlder((current) => [...page.messages, ...current]);
      setHasOlder(page.hasMore);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Chargement impossible.');
    }
  }

  async function send() {
    const content = draft.trim();
    if (!content || isSending || !other) return;
    setIsSending(true); setError(null);
    try {
      if (isNew) {
        const started = await messageApi.start(other.id, content);
        setDraft('');
        router.replace({ pathname: '/conversation/[id]', params: { id: started.conversationId } } as unknown as Href);
        return;
      }
      const message = await messageApi.reply(params.id, content);
      setDraft('');
      setThread((current) => current && { ...current, messages: [...current.messages, message] });
      setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 50);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Envoi impossible.');
    } finally {
      setIsSending(false);
    }
  }

  function report(message: DirectMessage) {
    confirmAction({
      title: 'Signaler ce message ?', message: 'L’équipe Kreya pourra le lire pour vérifier. Tu peux aussi bloquer cette personne depuis ton profil.', confirmLabel: 'Signaler',
      onConfirm: () => router.push({ pathname: '/report-content', params: { targetType: 'direct_message', targetId: message.id, title: message.content.length > 80 ? `${message.content.slice(0, 78)}…` : message.content } } as unknown as Href),
    });
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: palette.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <Stack.Screen options={{ title: other.name }} />
      <ScrollView ref={scroller} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1 }}
        onContentSizeChange={() => { if (!older.length) scroller.current?.scrollToEnd({ animated: false }); }}
        contentContainerStyle={{ padding: layout.pagePadding, gap: 6, paddingBottom: 18, width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center', flexGrow: 1 }}>
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 14 }}>
          <Avatar name={other.name} size={64} />
          <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>{other.name}</Text>
          {other.shopSlug ? (
            <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: other.shopSlug! } } as unknown as Href)}>
              <Text style={{ color: palette.green, fontWeight: '900' }}>Créateur · Voir la boutique ›</Text>
            </Pressable>
          ) : null}
          {isNew ? <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 20, maxWidth: 320 }}>Présente-toi en quelques mots. {other.name.split(' ')[0]} recevra une notification.</Text> : null}
        </View>
        {hasOlder ? (
          <Pressable accessibilityRole="button" onPress={() => void loadOlder()} style={{ alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, backgroundColor: palette.sand, marginBottom: 6 }}>
            <Text style={{ color: palette.ink, fontSize: 12, fontWeight: '900' }}>Voir les messages plus anciens</Text>
          </Pressable>
        ) : null}
        {messages.map((message, index) => {
          const mine = message.senderId === user?.id;
          const previous = messages[index - 1];
          const newDay = !previous || dayLabel(previous.createdAt) !== dayLabel(message.createdAt);
          const grouped = previous && !newDay && previous.senderId === message.senderId;
          return (
            <View key={message.id} style={{ gap: 6 }}>
              {newDay ? <Text style={{ alignSelf: 'center', marginVertical: 8, color: palette.muted, fontSize: 12, fontWeight: '800' }}>{dayLabel(message.createdAt)}</Text> : null}
              <Pressable accessibilityHint={mine ? undefined : 'Appui long pour signaler'} onLongPress={mine ? undefined : () => report(message)} delayLongPress={450}
                style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', marginTop: grouped ? -2 : 4, paddingHorizontal: 14, paddingVertical: 10, gap: 3, borderRadius: 20,
                  borderBottomRightRadius: mine ? 6 : 20, borderBottomLeftRadius: mine ? 20 : 6, backgroundColor: mine ? palette.green : palette.white, borderWidth: mine ? 0 : 1, borderColor: palette.line }}>
                <Text selectable style={{ color: mine ? palette.white : palette.ink, fontSize: 15, lineHeight: 21 }}>{message.content}</Text>
                <Text style={{ alignSelf: 'flex-end', color: mine ? '#BFD9CD' : palette.muted, fontSize: 10, fontWeight: '700' }}>{timeLabel(message.createdAt)}</Text>
              </Pressable>
              {mine && message.id === lastMine?.id && seen ? <Text style={{ alignSelf: 'flex-end', color: palette.muted, fontSize: 11, fontWeight: '800' }}>Vu</Text> : null}
            </View>
          );
        })}
      </ScrollView>
      <View style={{ borderTopWidth: 1, borderTopColor: palette.line, backgroundColor: palette.white }}>
        <View style={{ width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center', padding: 10, paddingBottom: 14, gap: 6 }}>
          {error ? <Text accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800', paddingHorizontal: 6 }}>{error}</Text> : null}
          {canReply ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <TextInput accessibilityLabel={`Message à ${other.name}`} value={draft} onChangeText={setDraft} maxLength={2000} multiline placeholder="Écris ton message…" placeholderTextColor="#8A958F"
                style={{ flex: 1, minHeight: 46, maxHeight: 130, paddingHorizontal: 15, paddingVertical: 12, borderRadius: 23, backgroundColor: palette.canvas, borderWidth: 1, borderColor: palette.line, color: palette.ink, fontSize: 15 }} />
              <Pressable accessibilityRole="button" accessibilityLabel="Envoyer" disabled={!draft.trim() || isSending} onPress={() => void send()}
                style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: draft.trim() ? palette.coral : '#C8CECA' }}>
                <Text style={{ color: palette.white, fontSize: 18, fontWeight: '900' }}>{isSending ? '…' : '➤'}</Text>
              </Pressable>
            </View>
          ) : (
            <Text selectable style={{ color: palette.muted, textAlign: 'center', padding: 8 }}>Tu ne peux plus répondre dans cette conversation.</Text>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
