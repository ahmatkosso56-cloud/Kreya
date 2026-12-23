import * as Clipboard from 'expo-clipboard';
import { Share } from 'react-native';

/** Adresse publique de l’app, pour construire des liens partageables. */
export function publicUrl(path: string) {
  const base = process.env.EXPO_PUBLIC_APP_URL
    || (process.env.EXPO_OS === 'web' ? globalThis.location?.origin : undefined)
    || process.env.EXPO_PUBLIC_API_URL
    || 'https://kreya.app';
  return `${base.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}

/**
 * Ouvre la feuille de partage (WhatsApp, SMS…). Sur un navigateur sans partage natif,
 * copie le lien : retourne alors « copied ».
 */
export async function shareLink(title: string, path: string): Promise<'shared' | 'copied' | 'cancelled'> {
  const url = publicUrl(path);
  if (process.env.EXPO_OS === 'web') {
    const nav = globalThis.navigator as Navigator | undefined;
    // Partage natif sur téléphone ; sur ordinateur, copier le lien est plus utile.
    const touch = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
    if (touch && nav?.share) {
      try { await nav.share({ title, url }); return 'shared'; } catch { return 'cancelled'; }
    }
    await Clipboard.setStringAsync(url);
    return 'copied';
  }
  const result = await Share.share({ message: `${title}\n${url}`, url, title });
  return result.action === Share.dismissedAction ? 'cancelled' : 'shared';
}
