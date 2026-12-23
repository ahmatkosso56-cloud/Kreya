import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { LiveTile } from '@/components/live-card';
import { Avatar } from '@/components/ui/avatar';
import { palette, softShadow } from '@/constants/kreya-theme';
import { formatPrice } from '@/data/mock-products';
import { useNowOnce } from '@/hooks/use-now';
import type { SearchCreator, SearchGroup } from '@/types/catalog';
import { searchApi, type GlobalSearch } from '@/utils/search-api';

const EMPTY: GlobalSearch = { creators: [], groups: [], lives: [] };

/**
 * Au-dessus des formations et produits : les créateurs, communautés et lives qui correspondent.
 * Rien ne s’affiche avant 2 lettres, ni quand rien ne correspond.
 */
export function GlobalSearchResults({ query }: { query: string }) {
  const now = useNowOnce();
  const trimmed = query.trim();
  const [result, setResult] = useState<{ query: string; data: GlobalSearch }>({ query: '', data: EMPTY });

  useEffect(() => {
    if (!searchApi.enabled || trimmed.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void searchApi.search(trimmed, controller.signal)
        .then((data) => setResult({ query: trimmed, data }))
        .catch(() => undefined);
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [trimmed]);

  // Les résultats d’une recherche précédente ne restent pas affichés.
  const data = trimmed.length >= 2 && result.query === trimmed ? result.data : EMPTY;
  if (!data.creators.length && !data.groups.length && !data.lives.length) return null;

  return (
    <View style={{ gap: 18 }}>
      {data.creators.length ? (
        <Block title="Créateurs">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {data.creators.map((creator) => <CreatorChip key={creator.userId} creator={creator} />)}
          </ScrollView>
        </Block>
      ) : null}
      {data.groups.length ? (
        <Block title="Communautés">
          {data.groups.map((group) => <GroupRow key={group.id} group={group} />)}
        </Block>
      ) : null}
      {data.lives.length ? (
        <Block title="Lives à venir">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {data.lives.map((live) => <LiveTile key={live.id} live={live} now={now} />)}
          </ScrollView>
        </Block>
      ) : null}
      <Text style={{ color: palette.muted, fontSize: 13, fontWeight: '700' }}>FORMATIONS ET PRODUITS</Text>
    </View>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text selectable accessibilityRole="header" style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>{title}</Text>
      {children}
    </View>
  );
}

function CreatorChip({ creator }: { creator: SearchCreator }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Boutique de ${creator.name}`} onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: creator.slug } } as unknown as Href)} style={({ pressed }) => ({ width: 150, padding: 14, gap: 8, alignItems: 'center', borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow, opacity: pressed ? 0.85 : 1 })}>
      {creator.avatarUrl ? <Image source={{ uri: creator.avatarUrl }} style={{ width: 58, height: 58, borderRadius: 29 }} contentFit="cover" /> : <Avatar name={creator.name} size={58} />}
      <Text numberOfLines={1} style={{ color: palette.ink, fontSize: 14, fontWeight: '900', textAlign: 'center' }}>{creator.name}{creator.verified ? ' ✓' : ''}</Text>
      <Text style={{ color: palette.green, fontSize: 12, fontWeight: '800' }}>{creator.contentCount ? `${creator.contentCount} contenu${creator.contentCount > 1 ? 's' : ''}` : 'Voir la boutique'}</Text>
    </Pressable>
  );
}

function GroupRow({ group }: { group: SearchGroup }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Communauté ${group.name}`} onPress={() => router.push({ pathname: '/group/[id]', params: { id: group.id } } as unknown as Href)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: group.accent || palette.green, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: palette.white, fontSize: 19, fontWeight: '900' }}>{group.name.trim().charAt(0).toLocaleUpperCase('fr')}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ color: palette.ink, fontSize: 15, fontWeight: '900' }}>{group.name}</Text>
        <Text numberOfLines={1} style={{ color: palette.muted, fontSize: 12 }}>par {group.ownerName} · {group.memberCount} membre{group.memberCount > 1 ? 's' : ''}{group.price ? ` · premium ${formatPrice(group.price, group.currency)}` : ''}</Text>
      </View>
      <Text style={{ color: palette.green, fontWeight: '900' }}>›</Text>
    </Pressable>
  );
}
