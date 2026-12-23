import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import type { BlockedUser } from '@/types/safety';
import { safetyApi } from '@/utils/safety-api';

export default function BlockedUsersScreen() {
  const [users, setUsers] = useState<BlockedUser[]>([]); const [isLoading, setIsLoading] = useState(true); const [error, setError] = useState<string | null>(null);
  useEffect(() => { let active = true; void safetyApi.listBlocked().then((items) => { if (active) setUsers(items); }).catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Liste indisponible.'); }).finally(() => { if (active) setIsLoading(false); }); return () => { active = false; }; }, []);
  async function unblock(id: string) { setError(null); try { await safetyApi.setBlocked(id, false); setUsers((current) => current.filter((user) => user.id !== id)); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Déblocage impossible.'); } }
  return <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 40 }}><Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Tu ne vois plus les publications ni les commentaires des personnes bloquées.</Text>{isLoading ? <ActivityIndicator color={palette.green} /> : null}{error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger }}>{error}</Text> : null}{users.map((user) => <View key={user.id} style={{ padding: 16, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: palette.sand, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: palette.green, fontWeight: '900' }}>{user.name.charAt(0)}</Text></View><Text selectable style={{ flex: 1, color: palette.ink, fontWeight: '900' }}>{user.name}</Text><Pressable accessibilityRole="button" onPress={() => void unblock(user.id)}><Text style={{ color: palette.coral, fontWeight: '900' }}>Débloquer</Text></Pressable></View>)}{!isLoading && users.length === 0 ? <Text selectable style={{ padding: 24, textAlign: 'center', color: palette.muted }}>Aucun utilisateur bloqué.</Text> : null}</ScrollView>;
}
