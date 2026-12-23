import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { GlobalSearchResults } from '@/components/global-search-results';
import { ProductCard } from '@/components/product-card';
import { palette } from '@/constants/kreya-theme';
import { productCategories } from '@/data/product-categories';
import { useCatalogSearch } from '@/hooks/use-catalog-search';
import { useFavorites } from '@/hooks/use-favorites';
import { useSession } from '@/providers/session-provider';
import type { CatalogItemType, CatalogSort } from '@/types/catalog';
import { catalogHref, toProductCard } from '@/utils/catalog-card';

export default function MarketplaceScreen() {
  const params = useLocalSearchParams<{ type?: string; category?: string }>();
  const { user } = useSession();
  const { productIds: favoriteIds, toggle: toggleFavorite } = useFavorites();
  const [query, setQuery] = useState('');
  const [type, setType] = useState<'all' | CatalogItemType>(params.type === 'course' || params.type === 'product' ? params.type : 'all');
  const [category, setCategory] = useState<string>(productCategories.some((item) => item.id === params.category) ? params.category! : 'all');
  const [sort, setSort] = useState<CatalogSort>('recent');
  const [freeOnly, setFreeOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const filters = useMemo(() => ({ query, type, category, freeOnly, sort }), [category, freeOnly, query, sort, type]);
  const { items, total, isLoading, error, hasMore, loadMore, retry } = useCatalogSearch(filters);
  const visibleItems = favoritesOnly ? items.filter((item) => item.itemType === 'product' && favoriteIds.includes(item.id)) : items;
  const count = favoritesOnly ? visibleItems.length : total;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 40 }}>
      <View style={{ gap: 6 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 30, fontWeight: '800' }}>Trouve ton prochain déclic</Text>
        <Text selectable style={{ color: palette.muted, fontSize: 15, lineHeight: 22 }}>Formations, produits, créateurs, communautés et lives pour avancer vraiment.</Text>
      </View>
      <TextInput accessibilityLabel="Rechercher sur Kreya" value={query} onChangeText={setQuery} placeholder="Formation, créateur, communauté, live…" placeholderTextColor="#8A958F" returnKeyType="search" style={{ minHeight: 54, borderRadius: 18, borderCurve: 'continuous', borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, color: palette.ink, paddingHorizontal: 16, fontSize: 15 }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {([['all', 'Tout'], ['product', 'Produits'], ['course', 'Formations']] as const).map(([value, label]) => <FilterChip key={value} label={label} selected={type === value} onPress={() => { setType(value); if (value === 'course') setCategory('all'); }} />)}
      </ScrollView>
      {type !== 'course' ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}><FilterChip label="Toutes catégories" selected={category === 'all'} onPress={() => setCategory('all')} />{productCategories.map((item) => <FilterChip key={item.id} label={item.label} selected={category === item.id} onPress={() => setCategory(item.id)} />)}</ScrollView> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <FilterChip label="Gratuits" selected={freeOnly} onPress={() => setFreeOnly((value) => !value)} />
        <FilterChip label="Mes favoris" selected={favoritesOnly} onPress={() => setFavoritesOnly((value) => !value)} />
        {([['recent', 'Récents'], ['popular', 'Populaires'], ['price-asc', 'Prix ↑'], ['price-desc', 'Prix ↓']] as const).map(([value, label]) => <FilterChip key={value} label={label} selected={sort === value} onPress={() => setSort(value)} />)}
      </ScrollView>
      {type === 'all' && !favoritesOnly ? <GlobalSearchResults query={query} /> : null}
      <Text selectable style={{ color: palette.muted, fontSize: 13, fontWeight: '700' }}>{count} RÉSULTAT{count === 1 ? '' : 'S'}</Text>
      {error ? <View style={{ padding: 22, borderRadius: 20, backgroundColor: '#FDE8E5', gap: 10 }}><Text selectable accessibilityRole="alert" style={{ textAlign: 'center', color: palette.danger, fontWeight: '800' }}>{error}</Text><Pressable accessibilityRole="button" onPress={retry}><Text style={{ textAlign: 'center', color: palette.ink, fontWeight: '900' }}>Réessayer</Text></Pressable></View> : null}
      <View style={{ gap: 16 }}>
        {visibleItems.map((item) => {
          return <ProductCard key={`${item.itemType}-${item.id}`} product={toProductCard(item)} href={catalogHref(item)} favorited={favoriteIds.includes(item.id)} onToggleFavorite={item.itemType === 'product' && user ? () => void toggleFavorite(item.id).catch(() => undefined) : undefined} />;
        })}
        {isLoading ? <ActivityIndicator color={palette.green} size="large" /> : null}
        {!isLoading && !error && visibleItems.length === 0 ? <View style={{ padding: 28, borderRadius: 22, backgroundColor: palette.sand, gap: 8 }}><Text selectable style={{ textAlign: 'center', color: palette.ink, fontSize: 18, fontWeight: '800' }}>Aucun résultat</Text><Text selectable style={{ textAlign: 'center', color: palette.muted, lineHeight: 21 }}>Essaie un terme plus général ou retire un filtre.</Text></View> : null}
        {hasMore && !favoritesOnly && !isLoading ? <Pressable accessibilityRole="button" onPress={loadMore} style={{ padding: 16, borderRadius: 18, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}><Text style={{ textAlign: 'center', color: palette.green, fontWeight: '900' }}>Afficher plus</Text></Pressable> : null}
      </View>
    </ScrollView>
  );
}

function FilterChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={{ paddingHorizontal: 13, paddingVertical: 10, borderRadius: 99, backgroundColor: selected ? palette.green : palette.white, borderWidth: 1, borderColor: selected ? palette.green : palette.line }}><Text style={{ color: selected ? palette.white : palette.ink, fontSize: 12, fontWeight: '800' }}>{label}</Text></Pressable>;
}
