import { Link, router, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { ContinueLearningCard } from '@/components/learning-cards';
import { LiveTile } from '@/components/live-card';
import { MessagesHeaderButton } from '@/components/message-button';
import { ProductCard } from '@/components/product-card';
import { SectionHeading } from '@/components/section-heading';
import { Avatar } from '@/components/ui/avatar';
import { palette } from '@/constants/kreya-theme';
import { formatPrice } from '@/data/mock-products';
import { productCategories } from '@/data/product-categories';
import { useCatalogSearch } from '@/hooks/use-catalog-search';
import { useCourseProgress } from '@/hooks/use-course-progress';
import { useCourses } from '@/hooks/use-courses';
import { useLibrary } from '@/hooks/use-library';
import { useNotifications } from '@/hooks/use-notifications';
import { useNowOnce } from '@/hooks/use-now';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { LiveEvent } from '@/types/live';
import { catalogHref, toProductCard } from '@/utils/catalog-card';
import { learningWeek, sortLearning } from '@/utils/learning';
import { liveApi } from '@/utils/live-api';

const categoryIcons: Record<string, string> = { business: '↗', ia: '◈', informatique: '⌘', design: '✦', marketing: '◎', langues: 'Aa', productivite: '✓', finance: '₣', 'developpement-personnel': '☺', entrepreneuriat: '▲' };
const categoryColors = [palette.greenSoft, palette.blueSoft, '#F2E5F0', palette.peach];
const popularFilters = { query: '', type: 'all', category: 'all', freeOnly: false, sort: 'popular' } as const;

export default function ClientHomeScreen() {
  const { user, switchRole, openAdmin } = useSession();
  const { productIds, library } = useLibrary();
  const resourceCount = library ? library.products.length + library.courses.length : productIds.length;
  const { unreadCount } = useNotifications();
  const now = useNowOnce();
  const [upcoming, setUpcoming] = useState<LiveEvent[]>([]);
  useRemoteLoad(liveApi.enabled ? `home.lives.${user?.id}` : null, () => liveApi.list('upcoming'), setUpcoming);
  const registered = upcoming.filter((live) => live.isRegistered);
  // « Continuer d’apprendre » : la formation en cours la plus récente, à la bonne leçon.
  const { courses: learning } = useCourses('learning');
  const { completedLessonIds, activity } = useCourseProgress();
  const { resume } = sortLearning(learning, completedLessonIds);
  const streak = learningWeek(activity, now).streak;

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
      <View style={{ paddingHorizontal: 20, gap: 18 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <Link href={'/profile' as Href} asChild>
            <Pressable accessibilityRole="button" accessibilityLabel="Mon profil" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar name={user?.name ?? 'Moi'} size={48} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text selectable style={{ color: palette.muted, fontSize: 14 }}>Bonjour {user?.name?.split(' ')[0]} 👋🏾</Text>
                <Text selectable style={{ color: palette.ink, fontSize: 24, lineHeight: 29, fontWeight: '900' }}>Qu’est-ce qu’on apprend ?</Text>
              </View>
            </Pressable>
          </Link>
          <MessagesHeaderButton />
          <Link href={'/notifications' as Href} asChild>
            <Pressable accessibilityRole="button" accessibilityLabel={unreadCount ? `Notifications, ${unreadCount} non lues` : 'Notifications'} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 18, fontWeight: '900', color: palette.ink }}>◷</Text>
              {unreadCount > 0 ? (
                <View style={{ position: 'absolute', right: -2, top: -3, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.coral }}>
                  <Text style={{ color: palette.white, fontSize: 10, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{unreadCount}</Text>
                </View>
              ) : null}
            </Pressable>
          </Link>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {[
            { href: '/library', label: 'Bibliothèque', detail: `${resourceCount} contenu${resourceCount === 1 ? '' : 's'}`, icon: '▤', background: palette.blueSoft, accent: palette.blue },
            { href: '/my-courses', label: 'Mes formations', detail: streak ? `🔥 ${streak} jour${streak > 1 ? 's' : ''}` : resume ? `${resume.percent} % fait` : 'Reprendre', icon: '▶', background: palette.greenSoft, accent: palette.green },
            { href: '/communities', label: 'Communautés', detail: 'Échanger', icon: '#', background: palette.peach, accent: palette.coral },
            { href: '/lives', label: 'Lives', detail: registered.length ? `${registered.length} inscription${registered.length === 1 ? '' : 's'}` : 'Agenda', icon: '●', background: palette.liveSoft, accent: palette.live },
          ].map((tile) => (
            <Link key={tile.href} href={tile.href as Href} asChild>
              <Pressable accessibilityRole="button" style={{ flexGrow: 1, flexBasis: 150, padding: 14, gap: 10, borderRadius: 20, borderCurve: 'continuous', backgroundColor: tile.background }}>
                <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: tile.accent, fontSize: 16, fontWeight: '900' }}>{tile.icon}</Text>
                </View>
                <View style={{ gap: 1 }}>
                  <Text style={{ color: palette.ink, fontSize: 15, fontWeight: '900' }}>{tile.label}</Text>
                  <Text style={{ color: tile.accent, fontSize: 12, fontWeight: '800' }}>{tile.detail}</Text>
                </View>
              </Pressable>
            </Link>
          ))}
        </View>

        {resume ? <ContinueLearningCard item={resume} /> : null}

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
              Rechercher une formation, un créateur, une communauté…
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

      {upcoming.length ? (
        <View style={{ gap: 14 }}>
          <View style={{ paddingHorizontal: 20 }}>
            <SectionHeading title="Prochains lives" action="Agenda" href={"/lives" as Href} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
            {upcoming.slice(0, 6).map((live) => <LiveTile key={live.id} live={live} now={now} />)}
          </ScrollView>
        </View>
      ) : null}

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
