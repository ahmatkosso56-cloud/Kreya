import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import { useSession } from '@/providers/session-provider';
import { setPendingRoute } from '@/utils/home-route';
import { messageApi } from '@/utils/message-api';

/** Ouvre la conversation avec cette personne, ou une conversation vide à démarrer. */
export async function openConversationWith(person: { id: string; name: string }) {
  const existing = await messageApi.findWith(person.id).catch(() => null);
  if (existing) router.push({ pathname: '/conversation/[id]', params: { id: existing } } as unknown as Href);
  else router.push({ pathname: '/conversation/[id]', params: { id: 'new', userId: person.id, name: person.name } } as unknown as Href);
}

/** Bouton « Écrire à … » : ramène à la connexion si la personne n’a pas de compte. */
export function MessageButton({ person, label, tone = 'light', returnTo }: { person: { id: string; name: string }; label?: string; tone?: 'light' | 'dark'; returnTo?: Href }) {
  const { user } = useSession();
  const [isOpening, setIsOpening] = useState(false);
  if (!messageApi.enabled || user?.id === person.id) return null;
  const dark = tone === 'dark';

  async function open() {
    if (!user) {
      if (returnTo) setPendingRoute(returnTo);
      router.push('/login');
      return;
    }
    setIsOpening(true);
    try { await openConversationWith(person); } finally { setIsOpening(false); }
  }

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? `Écrire à ${person.name}`} disabled={isOpening} onPress={() => void open()}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 99, backgroundColor: dark ? (pressed ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.18)') : (pressed ? palette.sand : palette.white), borderWidth: dark ? 0 : 1, borderColor: palette.line, opacity: isOpening ? 0.7 : 1 })}>
      <Text style={{ fontSize: 14 }}>✉</Text>
      <Text style={{ color: dark ? palette.white : palette.ink, fontSize: 13, fontWeight: '900' }}>{label ?? `Écrire à ${person.name.split(' ')[0]}`}</Text>
    </Pressable>
  );
}

/** Icône ronde de l’en-tête : ouvre la boîte de réception, avec le nombre de messages non lus. */
export function MessagesHeaderButton({ background = palette.white, color = palette.ink }: { background?: string; color?: string }) {
  const { user } = useSession();
  const [unread, setUnread] = useState(0);
  useFocusEffect(useCallback(() => {
    if (!messageApi.enabled || !user) return;
    let active = true;
    void messageApi.inbox().then((inbox) => { if (active) setUnread(inbox.unreadTotal); }).catch(() => undefined);
    return () => { active = false; };
  }, [user]));
  if (!messageApi.enabled || !user) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={unread ? `Messages, ${unread} non lus` : 'Messages'} onPress={() => router.push('/messages' as Href)}
      style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: background, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 18, fontWeight: '900', color }}>✉</Text>
      {unread > 0 ? (
        <View style={{ position: 'absolute', right: -2, top: -3, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.coral }}>
          <Text style={{ color: palette.white, fontSize: 10, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{unread > 99 ? '99+' : unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
