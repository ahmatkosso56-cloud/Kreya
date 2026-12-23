import { Redirect } from 'expo-router';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';

import { AdminMobileNav, AdminSidebar } from '@/components/admin/admin-sidebar';
import { AdminTopbar } from '@/components/admin/admin-topbar';
import { adminColors } from '@/components/admin/admin-theme';
import { useSession } from '@/providers/session-provider';

export function AdminLayout({ title, search, onSearchChange, children }: { title: string; search?: string; onSearchChange?: (value: string) => void; children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const { user, isLoading } = useSession();
  const desktop = width >= 1040;

  if (!isLoading && !user) return <Redirect href="/login" />;
  if (!isLoading && user?.role !== 'admin') {
    return (
      <View style={{ flex: 1, backgroundColor: adminColors.canvas, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <View style={{ width: '100%', maxWidth: 520, padding: 24, borderRadius: 28, backgroundColor: adminColors.white, borderWidth: 1, borderColor: adminColors.border, gap: 10, boxShadow: adminColors.cardShadow }}>
          <Text selectable style={{ color: adminColors.text, fontSize: 24, fontWeight: '900' }}>Accès administrateur requis</Text>
          <Text selectable style={{ color: adminColors.muted, lineHeight: 21 }}>Cet espace est réservé à l’équipe Kreya.</Text>
        </View>
      </View>
    );
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: adminColors.canvas }} contentContainerStyle={{ padding: desktop ? 26 : 16, gap: 18, paddingBottom: 48 }}>
      <View style={{ width: '100%', maxWidth: 1560, alignSelf: 'center', flexDirection: desktop ? 'row' : 'column', gap: 18 }}>
        {desktop ? <AdminSidebar /> : <AdminMobileNav />}
        <View style={{ flex: desktop ? 1 : undefined, minWidth: 0, gap: 18 }}>
          <AdminTopbar title={title} search={search} onSearchChange={onSearchChange} />
          {children}
        </View>
      </View>
    </ScrollView>
  );
}
