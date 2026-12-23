import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { visibilityLabels } from '@/constants/group-labels';
import { palette } from '@/constants/kreya-theme';
import { useCommunities } from '@/hooks/use-communities';
import { useSession } from '@/providers/session-provider';
import { confirmAction } from '@/utils/confirm';

export default function CreatorGroupsScreen() {
  const { user } = useSession();
  const { groups, removeGroup } = useCommunities();
  const [error, setError] = useState<string | null>(null);
  const ownedGroups = groups.filter((group) => group.ownerId === user?.id);

  async function remove(groupId: string) {
    setError(null);
    try { await removeGroup(groupId); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Suppression impossible.'); }
  }

  function confirmRemove(group: (typeof groups)[number]) {
    confirmAction({ title: `Supprimer « ${group.name} » ?`, message: 'Les membres n’y auront plus accès.', confirmLabel: 'Supprimer', onConfirm: () => void remove(group.id) });
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 42 }}>
      <Link href={'/create-group' as Href} asChild>
        <Pressable style={{ minHeight: 54, borderRadius: 18, backgroundColor: palette.coral, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: palette.white, fontWeight: '900' }}>＋ Créer un groupe</Text>
        </Pressable>
      </Link>
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}
      {ownedGroups.map((group) => (
        <View key={group.id} style={{ borderRadius: 23, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, overflow: 'hidden' }}>
          <Link href={{ pathname: '/group/[id]', params: { id: group.id } } as unknown as Href} asChild>
            <Pressable style={{ padding: 18, gap: 10 }}>
              <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: `${group.accent}20`, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: group.accent, fontSize: 21, fontWeight: '900' }}>#</Text></View>
              <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>{group.name}</Text>
              <Text selectable numberOfLines={2} style={{ color: palette.muted, lineHeight: 20 }}>{group.description}</Text>
              <Text selectable style={{ color: group.accent, fontSize: 12, fontWeight: '900' }}>{visibilityLabels[group.visibility].toUpperCase()} · {group.memberIds.length} membre{group.memberIds.length === 1 ? '' : 's'} · {group.posts.length} publication{group.posts.length === 1 ? '' : 's'}</Text>
              {group.joinRequests.length ? <Text selectable style={{ color: palette.coral, fontSize: 12, fontWeight: '900' }}>{group.joinRequests.length} demande{group.joinRequests.length === 1 ? '' : 's'} à traiter</Text> : null}
            </Pressable>
          </Link>
          <Pressable
            onPress={() => confirmRemove(group)}
            style={{ minHeight: 46, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: palette.line }}>
            <Text style={{ color: palette.danger, fontWeight: '900' }}>Supprimer le groupe</Text>
          </Pressable>
        </View>
      ))}
      {!ownedGroups.length ? (
        <View style={{ padding: 30, borderRadius: 24, backgroundColor: palette.sand, alignItems: 'center', gap: 10 }}>
          <Text style={{ fontSize: 40 }}>#</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>Aucun groupe créé</Text>
          <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>Crée un lieu où tes clients peuvent apprendre ensemble et rester engagés.</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}
