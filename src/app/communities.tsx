import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { LoadingView, StateMessage } from '@/components/state-message';
import { AvatarStack } from '@/components/ui/avatar';
import { Pill } from '@/components/ui/pill';
import { visibilityLabels } from '@/constants/group-labels';
import { formatMoney } from '@/data/payment-countries';
import { layout, palette, softShadow } from '@/constants/kreya-theme';
import { useCommunities } from '@/hooks/use-communities';
import { useSession } from '@/providers/session-provider';
import type { CommunityGroup } from '@/types/community';

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr');

export default function CommunitiesScreen() {
  const { user } = useSession();
  const { groups, isLoading, error, reload } = useCommunities();
  const [query, setQuery] = useState('');
  const search = normalize(query.trim());
  const matches = search ? groups.filter((group) => normalize(`${group.name} ${group.description}`).includes(search)) : groups;
  const isMine = (group: CommunityGroup) => !!user && (group.memberIds.includes(user.id) || group.ownerId === user.id);
  const joined = matches.filter(isMine);
  // Les groupes les plus vivants d’abord : c’est ce que l’on veut rejoindre.
  const discover = matches.filter((group) => !isMine(group)).sort((a, b) => (b.postCount ?? b.posts.length) + b.memberIds.length - ((a.postCount ?? a.posts.length) + a.memberIds.length));
  const canCreate = user?.role === 'creator';

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, paddingBottom: 42, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: layout.maxWidth, gap: 20 }}>
        <View style={{ padding: 22, gap: 14, borderRadius: 28, borderCurve: 'continuous', backgroundColor: palette.coral, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', width: 190, height: 190, borderRadius: 95, right: -60, top: -70, backgroundColor: 'rgba(255,255,255,0.14)' }} />
          <Text selectable style={{ color: palette.white, fontSize: 28, lineHeight: 33, fontWeight: '900' }}>On avance mieux ensemble.</Text>
          <Text selectable style={{ color: 'rgba(255,255,255,0.9)', lineHeight: 21 }}>Pose tes questions, partage tes progrès et participe aux lives de ta communauté.</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 48, borderRadius: 16, backgroundColor: palette.white }}>
            <Text style={{ color: palette.muted, fontSize: 16 }}>⌕</Text>
            <TextInput value={query} onChangeText={setQuery} placeholder="Chercher une communauté" placeholderTextColor={palette.muted} accessibilityLabel="Chercher une communauté" style={{ flex: 1, color: palette.ink, fontSize: 15, paddingVertical: 10 }} />
          </View>
        </View>

        {canCreate ? (
          <Link href={'/create-group' as Href} asChild>
            <Pressable accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: palette.coral, backgroundColor: palette.peach }}>
              <Text style={{ color: palette.coral, fontSize: 22, fontWeight: '900' }}>＋</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.ink, fontWeight: '900' }}>Créer ma communauté</Text>
                <Text style={{ color: palette.muted, fontSize: 13 }}>Publique, sur demande ou premium.</Text>
              </View>
            </Pressable>
          </Link>
        ) : null}

        {joined.length ? <Section title="Mes communautés" groups={joined} /> : null}
        {discover.length ? <Section title={joined.length ? 'À découvrir' : 'Communautés à rejoindre'} groups={discover} /> : null}
        {!groups.length && isLoading ? <LoadingView /> : null}
        {error ? <StateMessage title="Chargement impossible" message={error} actionLabel="Réessayer" onAction={reload} /> : null}
        {!groups.length && !isLoading && !error ? <StateMessage icon="#" title="Aucune communauté pour l’instant" message="Les communautés créées sur Kreya apparaîtront ici." /> : null}
        {groups.length && !matches.length ? <StateMessage icon="⌕" title="Aucun résultat" message={`Aucune communauté ne correspond à « ${query.trim()} ».`} actionLabel="Effacer la recherche" onAction={() => setQuery('')} /> : null}
      </View>
    </ScrollView>
  );
}

function Section({ title, groups }: { title: string; groups: CommunityGroup[] }) {
  return (
    <View style={{ gap: 12 }}>
      <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {groups.map((group) => <GroupCard key={group.id} group={group} />)}
      </View>
    </View>
  );
}

function GroupCard({ group }: { group: CommunityGroup }) {
  const voices = [...new Set(group.posts.map((post) => post.authorName))];
  const latest = group.posts.reduce<CommunityGroup['posts'][number] | undefined>((best, post) => (!best || post.createdAt > best.createdAt ? post : best), undefined);
  const members = group.memberIds.length;
  const posts = group.postCount ?? group.posts.length;
  return (
    <Link href={{ pathname: '/group/[id]', params: { id: group.id } } as unknown as Href} asChild>
      <Pressable accessibilityRole="button" style={{ flexGrow: 1, flexBasis: 280, borderRadius: 24, borderCurve: 'continuous', backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow, overflow: 'hidden' }}>
        <View style={{ height: 64, backgroundColor: group.accent, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', width: 120, height: 120, borderRadius: 60, right: -30, top: -60, backgroundColor: 'rgba(255,255,255,0.16)' }} />
        </View>
        <View style={{ marginTop: -26, marginLeft: 16, width: 52, height: 52, borderRadius: 18, borderCurve: 'continuous', borderWidth: 3, borderColor: palette.white, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: `${group.accent}22`, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: group.accent, fontSize: 21, fontWeight: '900' }}>{group.name.trim().charAt(0).toLocaleUpperCase('fr')}</Text>
          </View>
        </View>
        <View style={{ padding: 16, paddingTop: 10, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text selectable numberOfLines={1} style={{ flexShrink: 1, color: palette.ink, fontSize: 17, fontWeight: '900' }}>{group.name}</Text>
            <Pill label={group.visibility === 'premium' && group.price ? `PREMIUM · ${formatMoney(group.price, group.currency)}` : visibilityLabels[group.visibility].toLocaleUpperCase('fr')} tone={group.visibility === 'public' ? 'green' : group.visibility === 'premium' ? 'yellow' : 'neutral'} />
          </View>
          <Text selectable numberOfLines={2} style={{ color: palette.muted, lineHeight: 20 }}>{group.description}</Text>
          {latest ? <Text numberOfLines={1} style={{ color: palette.ink, fontSize: 13 }}><Text style={{ fontWeight: '800' }}>{latest.authorName} : </Text>{latest.content}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {voices.length ? <AvatarStack names={voices} size={24} /> : null}
            <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '800' }}>{members} membre{members === 1 ? '' : 's'} · {posts} discussion{posts === 1 ? '' : 's'}</Text>
          </View>
        </View>
      </Pressable>
    </Link>
  );
}
