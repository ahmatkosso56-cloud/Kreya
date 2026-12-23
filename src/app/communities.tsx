import { Link, type Href } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { LoadingView, StateMessage } from '@/components/state-message';
import { visibilityLabels } from '@/constants/group-labels';
import { palette } from '@/constants/kreya-theme';
import { useCommunities } from '@/hooks/use-communities';
import { useSession } from '@/providers/session-provider';
import type { CommunityGroup } from '@/types/community';

export default function CommunitiesScreen() {
  const { user } = useSession();
  const { groups, isLoading, error, reload } = useCommunities();
  const joined = groups.filter((group) => user && group.memberIds.includes(user.id));
  const discover = groups.filter((group) => !user || !group.memberIds.includes(user.id));

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 42 }}>
      <View style={{ gap: 6 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 29, fontWeight: '900' }}>Communautés</Text>
        <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Apprends avec des personnes qui avancent vers le même objectif.</Text>
      </View>
      {joined.length ? <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>Mes groupes</Text> : null}
      {joined.map((group) => <GroupCard key={group.id} group={group} />)}
      {discover.length ? <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>À découvrir</Text> : null}
      {discover.map((group) => <GroupCard key={group.id} group={group} />)}
      {!groups.length && isLoading ? <LoadingView /> : null}
      {error ? <StateMessage title="Chargement impossible" message={error} actionLabel="Réessayer" onAction={reload} /> : null}
      {!groups.length && !isLoading && !error ? <StateMessage icon="#" title="Aucun groupe pour l’instant" message="Les communautés créées sur Kreya apparaîtront ici." /> : null}
    </ScrollView>
  );
}

function GroupCard({ group }: { group: CommunityGroup }) {
  return (
    <Link href={{ pathname: '/group/[id]', params: { id: group.id } } as unknown as Href} asChild>
      <Pressable style={{ padding: 18, borderRadius: 23, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 48, height: 48, borderRadius: 17, backgroundColor: `${group.accent}20`, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: group.accent, fontSize: 22, fontWeight: '900' }}>#</Text></View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text selectable style={{ color: palette.ink, fontSize: 17, fontWeight: '900' }}>{group.name}</Text>
            <Text selectable style={{ color: group.accent, fontSize: 11, fontWeight: '900' }}>{visibilityLabels[group.visibility].toUpperCase()} · {group.memberIds.length} membre{group.memberIds.length === 1 ? '' : 's'}{group.joinRequested ? ' · DEMANDE ENVOYÉE' : ''}</Text>
          </View>
          <Text style={{ color: palette.muted }}>›</Text>
        </View>
        <Text selectable numberOfLines={2} style={{ color: palette.muted, lineHeight: 20 }}>{group.description}</Text>
      </Pressable>
    </Link>
  );
}
