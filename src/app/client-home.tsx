import { Link, router, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { ProductCard } from '@/components/product-card';
import { SectionHeading } from '@/components/section-heading';
import { palette } from '@/constants/kreya-theme';
import { formatPrice } from '@/data/mock-products';
import { productCategories } from '@/data/product-categories';
import { useCatalogSearch } from '@/hooks/use-catalog-search';
import { useLibrary } from '@/hooks/use-library';
import { useNotifications } from '@/hooks/use-notifications';
import { useSession } from '@/providers/session-provider';
import { catalogHref, toProductCard } from '@/utils/catalog-card';

const categoryIcons: Record<string, string> = { business: '↗', ia: '◈', informatique: '⌘', design: '✦', marketing: '◎', langues: 'Aa', productivite: '✓', finance: '₣', 'developpement-personnel': '☺', entrepreneuriat: '▲' };
const categoryColors = [palette.greenSoft, palette.blueSoft, '#F2E5F0', palette.peach];
const popularFilters = { query: '', type: 'all', category: 'all', freeOnly: false, sort: 'popular' } as const;

export default function ClientHomeScreen() {
  const { user, switchRole, openAdmin } = useSession();
  const { productIds, library } = useLibrary();
  const resourceCount = library ? library.products.length + library.courses.length : productIds.length;
  const { unreadCount } = useNotifications();

  const { items: popular, isLoading, error, retry } = useCatalogSearch(popularFilters);
  const [spaceError, setSpaceError] = useState<string | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);
  const highlight = popular[0];
  const isAdmin = user?.accountRole === 'admin';

  async function openOtherSpace() {
    setIsSwitching(true);
    setSpaceError(null);
    try {
      if (isAdmin) await openAdmin();
      else await switchRole('creator');
      router.replace(isAdmin ? '/admin' : '/creator-dashboard');
    } catch (caught) {
      setSpaceError(caught instanceof Error ? caught.message : 'Changement d’espace impossible.');
      setIsSwitching(false);
    }
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ paddingBottom: 36, gap: 28 }}>
      <View style={{ paddingHorizontal: 20, gap: 20 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text selectable style={{ color: palette.muted, fontSize: 14 }}>
              Bonjour {user?.name} 👋🏾
            </Text>
            <Text selectable style={{ color: palette.ink, fontSize: 28, fontWeight: '800' }}>
              Qu’est-ce qu’on apprend ?
            </Text>
          </View>
          <Link href={'/notifications' as Href} asChild>
            <Pressable
              style={{
                width: 46,
                height: 46,
                borderRadius: 23,
                backgroundColor: palette.yellow,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text style={{ fontSize: 18, fontWeight: '900', color: palette.ink }}>◷</Text>
              {unreadCount > 0 ? (
                <View style={{ position: 'absolute', right: -2, top: -3, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.coral }}>
                  <Text style={{ color: palette.white, fontSize: 10, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{unreadCount}</Text>
                </View>
              ) : null}
            </Pressable>
          </Link>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Link href={'/library' as Href} asChild>
            <Pressable
              style={{ flex: 1, padding: 14, borderRadius: 18, backgroundColor: palette.blueSoft, gap: 4 }}>
              <Text selectable style={{ color: palette.blue, fontSize: 12, fontWeight: '800' }}>
                MA BIBLIOTHÈQUE
              </Text>
              <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>
                {resourceCount} contenu{resourceCount === 1 ? '' : 's'}
              </Text>
            </Pressable>
          </Link>
          <Link href={'/profile' as Href} asChild>
            <Pressable style={{ width: 96, padding: 14, borderRadius: 18, backgroundColor: palette.sand, gap: 4 }}>
              <Text style={{ fontSize: 20 }}>☺</Text>
              <Text selectable style={{ color: palette.ink, fontSize: 12, fontWeight: '800' }}>
                Profil
              </Text>
            </Pressable>
          </Link>
        </View>

        <Link href={'/my-courses' as Href} asChild>
          <Pressable
            style={{
              padding: 16,
              borderRadius: 18,
              backgroundColor: palette.greenSoft,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}>
            <View style={{ gap: 3 }}>
              <Text selectable style={{ color: palette.green, fontSize: 12, fontWeight: '900' }}>MES FORMATIONS</Text>
              <Text selectable style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>Continuer mon apprentissage</Text>
            </View>
            <Text style={{ color: palette.green, fontSize: 22 }}>▶</Text>
          </Pressable>
        </Link>

        <Link href={'/communities' as Href} asChild>
          <Pressable
            style={{
              padding: 16,
              borderRadius: 18,
              backgroundColor: palette.peach,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}>
            <View style={{ gap: 3 }}>
              <Text selectable style={{ color: palette.coral, fontSize: 12, fontWeight: '900' }}>COMMUNAUTÉS</Text>
              <Text selectable style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>Échanger et progresser ensemble</Text>
            </View>
            <Text style={{ color: palette.coral, fontSize: 23 }}>#</Text>
          </Pressable>
        </Link>

        <Link href="/marketplace" asChild>
          <Pressable
            accessibilityRole="button"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              borderRadius: 18,
              borderCurve: 'continuous',
              backgroundColor: palette.white,
              borderWidth: 1,
              borderColor: palette.line,
              paddingHorizontal: 16,
              minHeight: 54,
            }}>
            <Text style={{ fontSize: 18 }}>⌕</Text>
            <Text selectable style={{ color: palette.muted, fontSize: 15 }}>
              Rechercher une formation, un ebook…
            </Text>
          </Pressable>
        </Link>

        {highlight ? (
          <Link href={catalogHref(highlight)} asChild>
            <Pressable style={{ backgroundColor: palette.green, borderRadius: 28, borderCurve: 'continuous', padding: 22, minHeight: 172, overflow: 'hidden', justifyContent: 'space-between', gap: 14 }}>
              <View style={{ position: 'absolute', width: 150, height: 150, borderRadius: 75, backgroundColor: palette.mint, right: -35, bottom: -42, opacity: 0.36 }} />
              <Text style={{ color: palette.yellow, fontSize: 12, fontWeight: '900' }}>LE PLUS POPULAIRE</Text>
              <Text numberOfLines={3} style={{ maxWidth: 300, color: palette.white, fontSize: 24, lineHeight: 29, fontWeight: '800' }}>{highlight.title}</Text>
              <Text style={{ color: '#D8E9E1', fontSize: 14 }}>
                {highlight.creatorName} · {formatPrice(highlight.price, highlight.currency)}{highlight.lessonCount ? ` · ${highlight.lessonCount} leçon${highlight.lessonCount === 1 ? '' : 's'}` : ''}
              </Text>
            </Pressable>
          </Link>
        ) : null}
      </View>

      <View style={{ gap: 14 }}>
        <View style={{ paddingHorizontal: 20 }}>
          <SectionHeading title="Explorer par thème" />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
          {productCategories.map((category, index) => (
            <Link key={category.id} href={{ pathname: '/marketplace', params: { category: category.id } }} asChild>
              <Pressable accessibilityRole="button" style={{ alignItems: 'center', gap: 8, width: 84 }}>
                <View style={{ width: 62, height: 62, borderRadius: 20, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', backgroundColor: categoryColors[index % categoryColors.length] }}>
                  <Text style={{ color: palette.ink, fontSize: 22, fontWeight: '800' }}>{categoryIcons[category.id] ?? '•'}</Text>
                </View>
                <Text numberOfLines={2} style={{ color: palette.ink, fontSize: 12, fontWeight: '700', textAlign: 'center' }}>{category.label}</Text>
              </Pressable>
            </Link>
          ))}
        </ScrollView>
      </View>

      <View style={{ gap: 14 }}>
        <View style={{ paddingHorizontal: 20 }}>
          <SectionHeading title="Populaires maintenant" action="Tout voir" href="/marketplace" />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}>
          {popular.slice(0, 8).map((item) => <ProductCard key={`${item.itemType}-${item.id}`} product={toProductCard(item)} href={catalogHref(item)} featured />)}
          {isLoading ? <ActivityIndicator color={palette.green} /> : null}
          {error ? <Pressable accessibilityRole="button" onPress={retry}><Text style={{ color: palette.danger, fontWeight: '800' }}>{error} Réessayer</Text></Pressable> : null}
          {!isLoading && !error && !popular.length ? <Text style={{ color: palette.muted }}>Les premiers contenus arrivent bientôt.</Text> : null}
        </ScrollView>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 10 }}>
        <Pressable accessibilityRole="button" disabled={isSwitching} onPress={() => void openOtherSpace()} style={{ padding: 16, borderRadius: 18, backgroundColor: palette.sand, opacity: isSwitching ? 0.6 : 1 }}>
          <Text style={{ textAlign: 'center', color: palette.green, fontWeight: '800' }}>
            {isAdmin ? 'Ouvrir l’administration →' : user?.accountRole === 'client' ? 'Devenir créateur et vendre sur Kreya →' : 'Passer à mon espace créateur →'}
          </Text>
        </Pressable>
        {spaceError ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{spaceError}</Text> : null}
      </View>
    </ScrollView>
  );
}
