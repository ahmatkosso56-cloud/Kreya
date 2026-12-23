import { type Href, Link, router, usePathname } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { adminColors, adminRadius } from '@/components/admin/admin-theme';
import { useSession } from '@/providers/session-provider';

const items: { href: Href & string; label: string; icon: string }[] = [
  { href: '/admin', label: 'Vue d’ensemble', icon: '⌂' },
  { href: '/admin/payments', label: 'Paiements', icon: '₣' },
  { href: '/admin/withdrawals', label: 'Retraits', icon: '↑' },
  { href: '/admin/commissions', label: 'Commissions', icon: '%' },
  { href: '/admin/reports', label: 'Signalements', icon: '!' },
  { href: '/admin/users', label: 'Utilisateurs', icon: 'U' },
  { href: '/admin/creators', label: 'Créateurs', icon: 'C' },
  { href: '/admin/products', label: 'Produits', icon: 'P' },
  { href: '/admin/courses', label: 'Formations', icon: 'F' },
  { href: '/admin/audit', label: 'Journal', icon: '≡' },
];

const isActive = (pathname: string, href: string) => href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);

export function AdminSidebar() {
  const pathname = usePathname();
  const { user, signOut, switchRole } = useSession();
  return (
    <View style={{ width: 244, alignSelf: 'flex-start', borderRadius: adminRadius.card, backgroundColor: adminColors.white, borderWidth: 1, borderColor: adminColors.border, padding: 14, gap: 4, boxShadow: adminColors.subtleShadow }}>
      <View style={{ padding: 8, gap: 4 }}>
        <Text style={{ color: adminColors.deep, fontSize: 24, fontWeight: '900' }}>Kreya</Text>
        <Text numberOfLines={1} style={{ color: adminColors.muted, fontSize: 12 }}>{user?.name}</Text>
      </View>
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link key={item.href} href={item.href} asChild>
            <Pressable accessibilityRole="link" accessibilityState={{ selected: active }} style={{ minHeight: 44, borderRadius: 16, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: active ? adminColors.soft : 'transparent' }}>
              <Text style={{ width: 22, color: active ? adminColors.primary : adminColors.muted, fontWeight: '900', textAlign: 'center' }}>{item.icon}</Text>
              <Text style={{ flex: 1, color: active ? adminColors.deep : adminColors.muted, fontWeight: active ? '900' : '800' }}>{item.label}</Text>
            </Pressable>
          </Link>
        );
      })}
      <View style={{ height: 1, marginVertical: 6, backgroundColor: adminColors.border }} />
      <SideAction label="Voir l’application" onPress={() => void switchRole('client').then(() => router.replace('/client-home'))} />
      <SideAction label="Se déconnecter" onPress={() => void signOut().then(() => router.replace('/'))} />
    </View>
  );
}

function SideAction({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 40, paddingHorizontal: 12, justifyContent: 'center' }}><Text style={{ color: adminColors.muted, fontWeight: '800' }}>{label}</Text></Pressable>;
}

/** Sur petit écran, le menu devient une ligne qui défile. */
export function AdminMobileNav() {
  const pathname = usePathname();
  const { switchRole } = useSession();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link key={item.href} href={item.href} asChild>
            <Pressable accessibilityRole="link" accessibilityState={{ selected: active }} style={{ paddingHorizontal: 14, paddingVertical: 11, borderRadius: 99, borderWidth: 1, borderColor: active ? adminColors.primary : adminColors.border, backgroundColor: active ? adminColors.primary : adminColors.white }}>
              <Text style={{ color: active ? adminColors.white : adminColors.deep, fontWeight: '800', fontSize: 13 }}>{item.label}</Text>
            </Pressable>
          </Link>
        );
      })}
      <Pressable accessibilityRole="button" onPress={() => void switchRole('client').then(() => router.replace('/client-home'))} style={{ paddingHorizontal: 14, paddingVertical: 11 }}>
        <Text style={{ color: adminColors.muted, fontWeight: '800', fontSize: 13 }}>Voir l’application</Text>
      </Pressable>
    </ScrollView>
  );
}
