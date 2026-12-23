import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { LiveTile } from '@/components/live-card';
import { MessageButton } from '@/components/message-button';
import { ShareButton } from '@/components/share-button';
import { LoadingView, StateMessage } from '@/components/state-message';
import { Avatar } from '@/components/ui/avatar';
import { Pill } from '@/components/ui/pill';
import { layout, palette, softShadow } from '@/constants/kreya-theme';
import { formatPrice } from '@/data/mock-products';
import { categoryLabel } from '@/data/product-categories';
import { useNow } from '@/hooks/use-now';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import type { CreatorShop, ShopCourse, ShopGroup, ShopProduct, ShopRating, ShopReview } from '@/types/creator-shop';
import { creatorShopApi } from '@/utils/creator-shop-api';
import { relativeTime } from '@/utils/relative-time';

type Section = 'all' | 'courses' | 'products' | 'lives' | 'groups';

const GRID_GAP = 12;
const courseAccents = [palette.green, palette.plum, palette.blue, '#8A4B2F'] as const;

/** Vitrine publique d’un créateur : ce qu’il propose, ses lives, ses communautés et ce qu’en disent ses clients. */
export default function PublicShopScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const now = useNow();
  const { width } = useWindowDimensions();
  const contentWidth = Math.min(width, layout.maxWidth) - layout.pagePadding * 2;
  const columns = contentWidth >= 560 ? 3 : 2;
  const productWidth = Math.floor((contentWidth - GRID_GAP * (columns - 1)) / columns);
  const [shop, setShop] = useState<CreatorShop | null>(null);
  const [section, setSection] = useState<Section>('all');
  const { isLoading, error, reload } = useRemoteLoad(slug ? `shop.${slug}` : null, () => creatorShopApi.getPublic(slug), setShop);
  if (!shop && isLoading) return <LoadingView />;
  if (!shop) return <StateMessage icon="▤" title="Boutique introuvable" message={error ?? undefined} actionLabel="Réessayer" onAction={reload} />;

  const sections = ([
    { id: 'courses', label: 'Formations', count: shop.courses.length },
    { id: 'products', label: 'Produits', count: shop.products.length },
    { id: 'lives', label: 'Lives', count: shop.lives.length },
    { id: 'groups', label: 'Communautés', count: shop.groups.length },
  ] as const).filter((item) => item.count > 0);
  const shows = (id: Section) => section === 'all' || section === id;
  const isEmpty = sections.length === 0;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ paddingBottom: 48 }}
      refreshControl={<RefreshControl refreshing={isLoading && Boolean(shop)} onRefresh={reload} />}
    >
      <Stack.Screen options={{ title: shop.name }} />
      <View style={{ width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center', paddingHorizontal: layout.pagePadding, paddingTop: 16, gap: 24 }}>
        <ShopHero shop={shop} slug={slug} />

        {isEmpty ? (
          <View style={{ padding: 24, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 30 }}>🌱</Text>
            <Text selectable style={{ color: palette.ink, fontSize: 17, fontWeight: '900', textAlign: 'center' }}>{firstName(shop.name)} prépare sa boutique</Text>
            <Text selectable style={{ color: palette.muted, lineHeight: 20, textAlign: 'center' }}>Rien n’est encore publié. Reviens bientôt, ou partage cette page pour la faire connaître.</Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
            <Chip label="Tout" active={section === 'all'} onPress={() => setSection('all')} />
            {sections.map((item) => <Chip key={item.id} label={`${item.label} · ${item.count}`} active={section === item.id} onPress={() => setSection(item.id)} />)}
          </ScrollView>
        )}

        {shows('lives') && shop.lives.length ? (
          <ShopSection title="Prochains lives" subtitle="Inscris-toi pour recevoir un rappel avant le début.">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 4 }} style={{ marginHorizontal: -2 }}>
              {shop.lives.map((live) => <LiveTile key={live.id} live={live} now={now} />)}
            </ScrollView>
          </ShopSection>
        ) : null}

        {shows('courses') && shop.courses.length ? (
          <ShopSection title="Formations" subtitle="Apprends à ton rythme, en vidéo.">
            {shop.courses.map((course, index) => <CourseCard key={course.id} course={course} accent={courseAccents[index % courseAccents.length]} />)}
          </ShopSection>
        ) : null}

        {shows('products') && shop.products.length ? (
          <ShopSection title="Produits numériques" subtitle="Téléchargeables tout de suite après l’achat.">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP }}>
              {shop.products.map((product) => <ProductCard key={product.id} product={product} width={productWidth} />)}
            </View>
          </ShopSection>
        ) : null}

        {shows('groups') && shop.groups.length ? (
          <ShopSection title="Communautés" subtitle={`Échange avec les autres membres et avec ${firstName(shop.name)}.`}>
            {shop.groups.map((group) => <GroupCard key={group.id} group={group} />)}
          </ShopSection>
        ) : null}

        {section === 'all' && shop.reviews.length ? (
          <ShopSection title="Ce qu’en disent ses clients" subtitle={shop.stats.rating.count ? `${formatRating(shop.stats.rating.average)} sur 5, sur ${shop.stats.rating.count} avis` : undefined}>
            {shop.reviews.map((review) => <ReviewCard key={review.id} review={review} now={now} />)}
          </ShopSection>
        ) : null}
      </View>
    </ScrollView>
  );
}

function ShopHero({ shop, slug }: { shop: CreatorShop; slug: string }) {
  const links = [{ label: 'Site web', icon: '🌐', url: shop.websiteUrl }, { label: 'Instagram', icon: '📸', url: shop.instagramUrl }, { label: 'WhatsApp', icon: '💬', url: shop.whatsappUrl }]
    .filter((item): item is { label: string; icon: string; url: string } => Boolean(item.url));
  const published = shop.courses.length + shop.products.length;
  const since = new Date(shop.memberSince).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const stats = [
    // Une créatrice qui débute n’affiche pas « 0 client » : on montre plutôt ce qui arrive.
    shop.stats.customers || !shop.lives.length
      ? { value: compact(shop.stats.customers), label: shop.stats.customers > 1 ? 'clients' : 'client' }
      : { value: String(shop.lives.length), label: shop.lives.length > 1 ? 'lives à venir' : 'live à venir' },
    shop.groups.length
      ? { value: compact(shop.stats.communityMembers), label: shop.stats.communityMembers > 1 ? 'membres' : 'membre' }
      : { value: String(published), label: published > 1 ? 'contenus' : 'contenu' },
    shop.stats.rating.count ? { value: `★ ${formatRating(shop.stats.rating.average)}`, label: `${shop.stats.rating.count} avis` } : { value: 'Nouveau', label: 'pas encore d’avis' },
  ];
  return (
    <View style={{ borderRadius: 30, overflow: 'hidden', backgroundColor: palette.green, boxShadow: softShadow }}>
      <View style={{ position: 'absolute', width: 220, height: 220, borderRadius: 110, right: -70, top: -90, backgroundColor: 'rgba(142,214,182,0.22)' }} />
      <View style={{ position: 'absolute', width: 140, height: 140, borderRadius: 70, left: -50, bottom: 40, backgroundColor: 'rgba(244,201,93,0.14)' }} />
      <View style={{ padding: 24, gap: 14, alignItems: 'center' }}>
        {shop.avatarUrl
          ? <Image source={{ uri: shop.avatarUrl }} accessibilityLabel={`Photo de ${shop.name}`} style={{ width: 96, height: 96, borderRadius: 48, borderWidth: 3, borderColor: palette.mint }} contentFit="cover" />
          : <Avatar name={shop.name} size={96} ring={palette.mint} />}
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Text selectable style={{ color: palette.white, fontSize: 28, lineHeight: 33, fontWeight: '900', textAlign: 'center' }}>{shop.name}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
            {shop.verified ? <Pill label="✓ PROFIL VÉRIFIÉ" tone="green" /> : null}
            <Pill label={`SUR KREYA DEPUIS ${since.toLocaleUpperCase('fr')}`} tone="glass" />
          </View>
        </View>
        <Text selectable style={{ color: '#D8E9E1', fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 520 }}>{shop.bio || `${firstName(shop.name)} partage ses formations, ses ressources et ses lives sur Kreya.`}</Text>
        {links.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {links.map((item) => (
              <Pressable key={item.label} accessibilityRole="link" accessibilityLabel={`${item.label} de ${shop.name}`} onPress={() => void Linking.openURL(item.url)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 99, backgroundColor: pressed ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.13)' })}>
                <Text style={{ fontSize: 13 }}>{item.icon}</Text>
                <Text style={{ color: palette.white, fontSize: 13, fontWeight: '800' }}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          <MessageButton person={{ id: shop.userId, name: shop.name }} tone="dark" returnTo={{ pathname: '/shop/[slug]', params: { slug } } as unknown as Href} />
          <ShareButton title={`${shop.name} sur Kreya`} path={`/shop/${slug}`} label="Partager la boutique" tone="dark" />
        </View>
      </View>
      <View style={{ flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.16)', paddingVertical: 14 }}>
        {stats.map((stat, index) => (
          <View key={stat.label} style={{ flex: 1, alignItems: 'center', gap: 2, borderLeftWidth: index ? 1 : 0, borderLeftColor: 'rgba(255,255,255,0.14)' }}>
            <Text style={{ color: palette.yellow, fontSize: 18, fontWeight: '900' }}>{stat.value}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 11, fontWeight: '700', textAlign: 'center' }}>{stat.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function CourseCard({ course, accent }: { course: ShopCourse; accent: string }) {
  const details = [`${course.moduleCount} module${course.moduleCount > 1 ? 's' : ''}`, `${course.lessonCount} leçon${course.lessonCount > 1 ? 's' : ''}`, course.studentCount ? `${compact(course.studentCount)} apprenant${course.studentCount > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Formation ${course.title}, ${formatPrice(course.price, course.currency)}`} onPress={() => router.push({ pathname: '/course-preview/[id]', params: { id: course.id } })} style={({ pressed }) => ({ flexDirection: 'row', borderRadius: 22, overflow: 'hidden', backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ width: 86, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 30 }}>🎓</Text>
      </View>
      <View style={{ flex: 1, padding: 15, gap: 6 }}>
        <Text numberOfLines={2} style={{ color: palette.ink, fontSize: 16, lineHeight: 21, fontWeight: '900' }}>{course.title}</Text>
        <Text numberOfLines={2} style={{ color: palette.muted, fontSize: 13, lineHeight: 18 }}>{course.description}</Text>
        <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '700' }}>{details}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Stars rating={course.rating} />
          <Text style={{ color: palette.green, fontSize: 15, fontWeight: '900' }}>{formatPrice(course.price, course.currency)}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function ProductCard({ product, width }: { product: ShopProduct; width: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Produit ${product.title}, ${formatPrice(product.price, product.currency)}`} onPress={() => router.push({ pathname: '/product/[id]', params: { id: product.id } } as unknown as Href)} style={({ pressed }) => ({ width, borderRadius: 22, overflow: 'hidden', backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow, opacity: pressed ? 0.85 : 1 })}>
      {product.coverUri
        ? <Image source={{ uri: product.coverUri }} accessibilityLabel={`Couverture de ${product.title}`} style={{ width: '100%', aspectRatio: 16 / 10, backgroundColor: palette.sand }} contentFit="cover" />
        : (
          <View style={{ width: '100%', aspectRatio: 16 / 10, backgroundColor: palette.peach, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 34 }}>📘</Text>
          </View>
        )}
      <View style={{ padding: 13, gap: 6, flex: 1 }}>
        <Text style={{ color: palette.coral, fontSize: 11, fontWeight: '900', letterSpacing: 0.3 }}>{categoryLabel(product.category).toLocaleUpperCase('fr')}</Text>
        <Text numberOfLines={2} style={{ color: palette.ink, fontSize: 15, lineHeight: 20, fontWeight: '900' }}>{product.title}</Text>
        <View style={{ flex: 1 }} />
        <Stars rating={product.rating} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <Text style={{ color: palette.green, fontSize: 15, fontWeight: '900' }}>{formatPrice(product.price, product.currency)}</Text>
          {product.buyerCount ? <Text style={{ color: palette.muted, fontSize: 11, fontWeight: '700' }}>{compact(product.buyerCount)} vente{product.buyerCount > 1 ? 's' : ''}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}

function GroupCard({ group }: { group: ShopGroup }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Communauté ${group.name}, ${group.memberCount} membres`} onPress={() => router.push({ pathname: '/group/[id]', params: { id: group.id } } as unknown as Href)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 15, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ width: 54, height: 54, borderRadius: 18, backgroundColor: group.accent || palette.green, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: palette.white, fontSize: 22, fontWeight: '900' }}>{group.name.trim().charAt(0).toLocaleUpperCase('fr')}</Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text numberOfLines={1} style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>{group.name}</Text>
        <Text numberOfLines={2} style={{ color: palette.muted, fontSize: 13, lineHeight: 18 }}>{group.description}</Text>
        <Text style={{ color: palette.green, fontSize: 12, fontWeight: '800' }}>{compact(group.memberCount)} membre{group.memberCount > 1 ? 's' : ''} · {compact(group.postCount)} discussion{group.postCount > 1 ? 's' : ''}</Text>
        {group.price ? <Text style={{ color: '#8C4B84', fontSize: 13, fontWeight: '900' }}>Premium · accès {formatPrice(group.price, group.currency)}</Text> : null}
      </View>
      <Text style={{ color: palette.green, fontSize: 13, fontWeight: '900' }}>Voir ›</Text>
    </Pressable>
  );
}

function ReviewCard({ review, now }: { review: ShopReview; now: number }) {
  return (
    <View style={{ padding: 16, gap: 10, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar name={review.firstName} size={34} />
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={{ color: palette.ink, fontSize: 14, fontWeight: '900' }}>{review.firstName}</Text>
          <Text numberOfLines={1} style={{ color: palette.muted, fontSize: 12 }}>{review.itemTitle} · {relativeTime(review.createdAt, now)}</Text>
        </View>
        <Text accessibilityLabel={`${review.rating} sur 5`} style={{ color: '#C98B0B', fontSize: 13, letterSpacing: 1 }}>{'★'.repeat(review.rating)}<Text style={{ color: palette.line }}>{'★'.repeat(5 - review.rating)}</Text></Text>
      </View>
      <Text selectable style={{ color: palette.ink, fontSize: 14, lineHeight: 21 }}>« {review.comment} »</Text>
    </View>
  );
}

function Stars({ rating }: { rating: ShopRating }) {
  if (!rating.count) return <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '700' }}>Pas encore d’avis</Text>;
  return (
    <Text accessibilityLabel={`${formatRating(rating.average)} sur 5, ${rating.count} avis`} style={{ color: palette.ink, fontSize: 12, fontWeight: '900' }}>
      <Text style={{ color: '#C98B0B' }}>★ </Text>{formatRating(rating.average)} <Text style={{ color: palette.muted, fontWeight: '700' }}>({rating.count})</Text>
    </Text>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={onPress} style={{ paddingHorizontal: 15, paddingVertical: 9, borderRadius: 99, backgroundColor: active ? palette.ink : palette.white, borderWidth: 1, borderColor: active ? palette.ink : palette.line }}>
      <Text style={{ color: active ? palette.white : palette.ink, fontSize: 13, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}

function ShopSection({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 3 }}>
        <Text selectable accessibilityRole="header" style={{ color: palette.ink, fontSize: 21, fontWeight: '900' }}>{title}</Text>
        {subtitle ? <Text selectable style={{ color: palette.muted, fontSize: 13 }}>{subtitle}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;
const formatRating = (value: number) => value.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
function compact(value: number) {
  if (value < 1000) return String(value);
  return `${(value / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k`;
}
