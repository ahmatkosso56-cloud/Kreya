import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';

import { onSessionChange, refreshSession, withChosenView } from '@/utils/api-client';
import { authApi, hasRemoteAuth } from '@/utils/auth-api';
import { readAuthSession, saveAuthSession, type StoredAuthSession } from '@/utils/auth-storage';
import { storage } from '@/utils/storage';

export type UserRole = 'client' | 'creator' | 'admin';
export type PublicUserRole = Exclude<UserRole, 'admin'>;

export type KreyaUser = {
  id: string;
  name: string;
  email: string;
  /** Espace affiché : un créateur peut passer en vue client. */
  role: UserRole;
  /** Rôle réel du compte côté serveur. */
  accountRole?: UserRole;
  phone?: string | null;
  avatarUrl?: string | null;
  emailVerified?: boolean;
};

type SessionContextValue = {
  user: KreyaUser | null;
  isLoading: boolean;
  signIn: (email: string, password: string, role: PublicUserRole) => Promise<KreyaUser>;
  register: (name: string, email: string, password: string, role: PublicUserRole) => Promise<KreyaUser>;
  switchRole: (role: PublicUserRole) => Promise<void>;
  /** Réservé aux comptes administrateur qui consultent l’app en vue client. */
  openAdmin: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (input: { name: string; phone?: string | null; avatarUrl?: string | null }) => Promise<KreyaUser>;
  markEmailVerified: () => Promise<void>;
};

export const PUSH_TOKEN_KEY = 'kreya.push-token';

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<StoredAuthSession | null>(null);
  const user = session?.user ?? null;
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const unsubscribe = onSessionChange((next) => { if (active) setSession(next); });
    void (async () => {
      const savedSession = await readAuthSession();
      if (!active) return;
      let current = savedSession;
      if (hasRemoteAuth() && savedSession) {
        // Seul un refus du serveur ferme la session : hors ligne, on garde l’utilisateur connecté.
        try { current = await refreshSession(); } catch { current = savedSession; }
      }
      if (!active) return;
      setSession(current);
      setIsLoading(false);
    })();
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const updateSession = useCallback(async (nextSession: StoredAuthSession | null) => {
    await saveAuthSession(nextSession);
    setSession(nextSession);
  }, []);

  // Toujours partir de la session enregistrée : ses jetons peuvent avoir été renouvelés entre-temps.
  const patchUser = useCallback(async (update: (user: KreyaUser) => KreyaUser) => {
    const current = await readAuthSession();
    if (!current) throw new Error('Session requise.');
    const nextUser = update(current.user);
    await updateSession({ ...current, user: nextUser });
    return nextUser;
  }, [updateSession]);

  const signIn = useCallback(
    async (email: string, password: string, role: PublicUserRole) => {
      if (hasRemoteAuth()) {
        const remoteSession = withChosenView(await authApi.login(email, password));
        await updateSession(remoteSession);
        return remoteSession.user;
      }
      const demoUser: KreyaUser = {
        id: `demo-${role}`,
        name: role === 'creator' ? 'Aïcha' : 'Mariam',
        email: email.trim().toLocaleLowerCase('fr'),
        role,
      };
      await updateSession({ user: demoUser });
      return demoUser;
    },
    [updateSession],
  );

  const register = useCallback(
    async (name: string, email: string, password: string, role: PublicUserRole) => {
      if (hasRemoteAuth()) {
        const remoteSession = withChosenView(await authApi.register(name, email, password, role));
        await updateSession(remoteSession);
        return remoteSession.user;
      }
      const localUser: KreyaUser = {
        id: `local-${Date.now()}`,
        name: name.trim(),
        email: email.trim().toLocaleLowerCase('fr'),
        role,
      };
      await updateSession({ user: localUser });
      return localUser;
    },
    [updateSession],
  );

  const signOut = useCallback(async () => {
    // Le jeton a pu être renouvelé depuis le dernier rendu : on lit la version enregistrée.
    const refreshToken = (await readAuthSession())?.refreshToken;
    const pushToken = storage.get<string | null>(PUSH_TOKEN_KEY, null) ?? undefined;
    await updateSession(null);
    storage.remove(PUSH_TOKEN_KEY);
    if (hasRemoteAuth() && refreshToken) {
      try { await authApi.logout(refreshToken, pushToken); } catch { /* La session locale est supprimée même hors ligne. */ }
    }
  }, [updateSession]);

  const updateProfile = useCallback(async (input: { name: string; phone?: string | null; avatarUrl?: string | null }) => {
    const nextUser = hasRemoteAuth() ? await authApi.updateProfile(input) : input;
    return patchUser((current) => ({ ...current, ...nextUser, role: current.role, accountRole: current.accountRole }));
  }, [patchUser]);

  const switchRole = useCallback(
    async (role: PublicUserRole) => {
      const accountRole = user?.accountRole ?? user?.role;
      if (role === 'creator' && hasRemoteAuth() && accountRole === 'client') {
        await authApi.activateCreator();
        await patchUser((current) => ({ ...current, role: 'creator', accountRole: 'creator' }));
        return;
      }
      await patchUser((current) => ({ ...current, role }));
    },
    [patchUser, user?.accountRole, user?.role],
  );

  const openAdmin = useCallback(async () => {
    if (user?.accountRole === 'admin') await patchUser((current) => ({ ...current, role: 'admin' }));
  }, [patchUser, user?.accountRole]);

  const markEmailVerified = useCallback(async () => {
    if (await readAuthSession()) await patchUser((current) => ({ ...current, emailVerified: true }));
  }, [patchUser]);

  const value = useMemo(
    () => ({ user, isLoading, signIn, register, switchRole, openAdmin, signOut, updateProfile, markEmailVerified }),
    [isLoading, markEmailVerified, openAdmin, register, signIn, signOut, switchRole, updateProfile, user],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const session = React.use(SessionContext);
  if (!session) throw new Error('useSession must be used inside SessionProvider');
  return session;
}
