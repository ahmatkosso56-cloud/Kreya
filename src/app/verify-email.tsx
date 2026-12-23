import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { LoadingView, StateMessage } from '@/components/state-message';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import { authApi } from '@/utils/auth-api';
import { homeRoute } from '@/utils/home-route';

/** Page ouverte depuis le lien reçu par e-mail, même sans être connecté sur cet appareil. */
export default function VerifyEmailScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { user, markEmailVerified } = useSession();
  const [isVerified, setIsVerified] = useState(false);
  const { error, reload } = useRemoteLoad(token ? `verify.${token}` : null, () => authApi.verifyEmail(token!), () => {
    setIsVerified(true);
    if (user) void markEmailVerified().catch(() => undefined);
  });

  const next = () => router.replace(user ? homeRoute(user) : '/login');
  if (!token) return <StateMessage icon="✉" title="Lien incomplet" message="Ouvre le lien reçu par e-mail, ou demande-en un nouveau dans Sécurité du compte." actionLabel="Continuer" onAction={next} />;
  if (isVerified) return <StateMessage icon="✓" title="Adresse e-mail vérifiée" message="Merci ! Ton compte Kreya est confirmé." actionLabel={user ? 'Retour à l’accueil' : 'Me connecter'} onAction={next} />;
  if (error) return <StateMessage icon="✉" title="Vérification impossible" message={`${error} Tu peux demander un nouveau lien dans Sécurité du compte.`} actionLabel="Réessayer" onAction={reload} />;
  return <LoadingView />;
}
