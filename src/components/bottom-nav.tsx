import { router, usePathname, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette, softShadow } from '@/constants/kreya-theme';
import { useSession } from '@/providers/session-provider';

type NavItem = { path: string; label: string; icon: string };

const clientItems: NavItem[] = [
  { path: '/client-home', label: 'Accueil', icon: '⌂' },
  { path: '/marketplace', label: 'Explorer', icon: '⌕' },
  { path: '/communities', label: 'Groupes', icon: '#' },
  { path: '/lives', label: 'Lives', icon: '●' },
  { path: '/profile', label: 'Profil', icon: '☺' },
];

const creatorItems: NavItem[] = [
  { path: '/creator-dashboard', label: 'Accueil', icon: '⌂' },
  { path: '/creator-products', label: 'Contenus', icon: '▤' },
  { path: '/communities', label: 'Groupes', icon: '#' },
  { path: '/creator-lives', label: 'Lives', icon: '●' },
  { path: '/wallet', label: 'Wallet', icon: '₣' },
];

/** Écrans principaux de l’espace connecté : ils affichent la barre et pas de bouton retour. */
export function navItemsFor(role: string | undefined) {
  if (role === 'client') return clientItems;
  if (role === 'creator') return creatorItems;
  return [];
}

export function isNavHub(role: string | undefined, path: string) {
  return navItemsFor(role).some((item) => item.path === path);
}

/** Barre de navigation du bas, sur les écrans principaux seulement. */
export function BottomNav() {
  const { user } = useSession();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const items = navItemsFor(user?.role);
  if (!user || !items.some((item) => item.path === pathname)) return null;

  return (
    <View style={{ paddingHorizontal: 12, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 10), backgroundColor: palette.canvas, alignItems: 'center' }}>
      <View accessibilityRole="tablist" style={{ width: '100%', maxWidth: 560, flexDirection: 'row', padding: 4, borderRadius: 24, borderCurve: 'continuous', backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow }}>
        {items.map((item) => {
          const active = item.path === pathname;
          return (
            <Pressable
              key={item.path}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: active }}
              // Remplacer plutôt qu’empiler : passer d’un onglet à l’autre n’allonge pas l’historique.
              onPress={() => { if (!active) router.replace(item.path as Href); }}
              style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 7, paddingHorizontal: 2, borderRadius: 18, backgroundColor: active ? palette.ink : 'transparent' }}>
              <Text style={{ color: active ? palette.white : palette.muted, fontSize: 16, fontWeight: '900' }}>{item.icon}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: active ? palette.white : palette.muted, fontSize: 10, fontWeight: '800', letterSpacing: -0.2 }}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
