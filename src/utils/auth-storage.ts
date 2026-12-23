import * as SecureStore from 'expo-secure-store';

import type { KreyaUser } from '@/providers/session-provider';

export type StoredAuthSession = {
  user: KreyaUser;
  accessToken?: string;
  refreshToken?: string;
};

const SESSION_KEY = 'kreya.session.v2';

export async function readAuthSession(): Promise<StoredAuthSession | null> {
  const raw = process.env.EXPO_OS === 'web'
    ? globalThis.sessionStorage?.getItem(SESSION_KEY)
    : await SecureStore.getItemAsync(SESSION_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as StoredAuthSession; } catch { return null; }
}

export async function saveAuthSession(session: StoredAuthSession | null) {
  if (process.env.EXPO_OS === 'web') {
    if (session) globalThis.sessionStorage?.setItem(SESSION_KEY, JSON.stringify(session));
    else globalThis.sessionStorage?.removeItem(SESSION_KEY);
    return;
  }
  if (session) await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
  else await SecureStore.deleteItemAsync(SESSION_KEY);
}
