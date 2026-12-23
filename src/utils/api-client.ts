import { fetch } from 'expo/fetch';

import type { UserRole } from '@/providers/session-provider';
import { readAuthSession, saveAuthSession, type StoredAuthSession } from '@/utils/auth-storage';

const apiUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
const REQUEST_TIMEOUT_MS = 25_000;

export const apiEnabled = Boolean(apiUrl);

export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

/** Pas de réponse du serveur (hors ligne, délai dépassé) : la session locale reste valable. */
export class ApiNetworkError extends Error {
  constructor() {
    super('Connexion impossible. Vérifie ton réseau puis réessaie.');
    this.name = 'ApiNetworkError';
  }
}

export type ApiRequestOptions = Omit<RequestInit, 'headers' | 'signal'> & {
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** `false` pour les routes publiques. */
  auth?: boolean;
  /** Délai maximal en millisecondes (25 s par défaut). */
  timeoutMs?: number;
};

type SessionListener = (session: StoredAuthSession | null) => void;
const sessionListeners = new Set<SessionListener>();

/** Prévient l’interface quand un appel API a renouvelé ou fermé la session. */
export function onSessionChange(listener: SessionListener) {
  sessionListeners.add(listener);
  return () => { sessionListeners.delete(listener); };
}

async function send(path: string, options: ApiRequestOptions, token?: string) {
  if (!apiUrl) throw new Error('API non configurée.');
  const { auth: _auth, timeoutMs = REQUEST_TIMEOUT_MS, signal, headers, ...init } = options;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort', cancel);
  try {
    const response = await fetch(`${apiUrl}${path}`, {
      ...init,
      body: init.body ?? undefined,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    });
    const data = response.status === 204 ? undefined : await response.json().catch(() => null) as unknown;
    return { status: response.status, ok: response.ok, data };
  } catch {
    if (signal?.aborted) throw Object.assign(new Error('Requête annulée.'), { name: 'AbortError' });
    throw new ApiNetworkError();
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}

function toError({ status, data }: { status: number; data: unknown }) {
  const body = data as { message?: string; code?: string } | null | undefined;
  return new ApiRequestError(body?.message ?? `Erreur serveur (${status})`, status, body?.code);
}

/** Un créateur ou un admin peut consulter l’app en vue client : ce choix survit au renouvellement de session. */
export function withChosenView(session: StoredAuthSession, previousRole?: UserRole): StoredAuthSession {
  const accountRole = session.user.role;
  const role = accountRole !== 'client' && previousRole === 'client' ? 'client' : accountRole;
  return { ...session, user: { ...session.user, role, accountRole } };
}

let pendingRefresh: Promise<StoredAuthSession | null> | null = null;

async function runRefresh(): Promise<StoredAuthSession | null> {
  const stored = await readAuthSession();
  if (!stored?.refreshToken) return null;
  const result = await send('/v1/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: stored.refreshToken }) });
  if (!result.ok && result.status !== 401) throw toError(result);
  // Déconnexion ou changement de compte pendant l’appel : on ne ressuscite pas l’ancienne session.
  const current = await readAuthSession();
  if (current?.refreshToken !== stored.refreshToken) return current;
  const next = result.ok ? withChosenView(result.data as StoredAuthSession, current.user.role) : null;
  await saveAuthSession(next);
  sessionListeners.forEach((listener) => listener(next));
  return next;
}

/** Le jeton de renouvellement ne sert qu’une fois : les appels simultanés partagent la même requête. */
export function refreshSession() {
  pendingRefresh ??= runRefresh().finally(() => { pendingRefresh = null; });
  return pendingRefresh;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const token = options.auth === false ? undefined : (await readAuthSession())?.accessToken;
  let result = await send(path, options, token);
  if (result.status === 401 && token) {
    const latest = (await readAuthSession())?.accessToken;
    const nextToken = latest && latest !== token ? latest : (await refreshSession())?.accessToken;
    if (!nextToken) throw new ApiRequestError('Ta session a expiré. Reconnecte-toi.', 401, 'SESSION_EXPIRED');
    result = await send(path, options, nextToken);
  }
  if (!result.ok) throw toError(result);
  return result.data as T;
}
