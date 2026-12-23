import { Image } from 'expo-image';
import { Link, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';

import { ShareButton } from '@/components/share-button';
import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { formatPrice } from '@/data/mock-products';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import type { CreatorShop } from '@/types/creator-shop';
import { creatorShopApi } from '@/utils/creator-shop-api';

export default function PublicShopScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [shop, setShop] = useState<CreatorShop | null>(null);
  const { isLoading, error, reload } = useRemoteLoad(slug ? `shop.${slug}` : null, () => creatorShopApi.getPublic(slug), setShop);
  if (!shop && isLoading) return <LoadingView />;
  if (!shop) return <StateMessage icon="▤" title="Boutique introuvable" message={error ?? undefined} actionLabel="Réessayer" onAction={reload} />;
  const links = [{ label: 'Site', url: shop.websiteUrl }, { label: 'Instagram', url: shop.instagramUrl }, { label: 'WhatsApp', url: shop.whatsappUrl }].filter((item): item is { label: string; url: string } => Boolean(item.url));
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 42 }}>
      <View style={{ padding: 24, borderRadius: 28, backgroundColor: palette.green, alignItems: 'center', gap: 11 }}>
        {shop.avatarUrl ? <Image source={{ uri: shop.avatarUrl }} style={{ width: 88, height: 88, borderRadius: 44 }} contentFit="cover" /> : <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: palette.yellow, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: palette.ink, fontSize: 34, fontWeight: '900' }}>{shop.name.charAt(0)}</Text></View>}
        <Text selectable style={{ color: palette.white, fontSize: 28, fontWeight: '900', textAlign: 'center' }}>{shop.name}</Text>
        {shop.verified ? <Text style={{ paddingHorizontal: 11, paddingVertical: 6, borderRadius: 99, overflow: 'hidden', backgroundColor: palette.mint, color: palette.green, fontSize: 12, fontWeight: '900' }}>✓ Profil vérifié</Text> : null}
        <Text selectable style={{ color: '#D8E9E1', lineHeight: 21, textAlign: 'center' }}>{shop.bio || 'Créateur sur Kreya'}</Text>
        <ShareButton title={`${shop.name} sur Kreya`} path={`/shop/${slug}`} label="Partager la boutique" tone="dark" />
        {links.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>{links.map((item) => <Pressable key={item.label} onPress={() => void Linking.openURL(item.url)} style={{ paddingHorizontal: 13, paddingVertical: 9, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.14)' }}><Text style={{ color: palette.white, fontWeight: '800' }}>{item.label}</Text></Pressable>)}</View> : null}
      </View>
      <ShopSection title="Produits" empty="Aucun produit publié.">{shop.products.map((product) => <Link key={product.id} href={{ pathname: '/product/[id]', params: { id: product.id } } as unknown as Href} asChild><Pressable style={cardStyle}><Text selectable style={titleStyle}>{product.title}</Text><Text selectable numberOfLines={2} style={detailStyle}>{product.description}</Text><Text selectable style={{ color: palette.green, fontWeight: '900' }}>{formatPrice(product.price, product.currency)}</Text></Pressable></Link>)}</ShopSection>
      <ShopSection title="Formations" empty="Aucune formation publiée.">{shop.courses.map((course) => <Link key={course.id} href={{ pathname: '/course-preview/[id]', params: { id: course.id } }} asChild><Pressable style={cardStyle}><Text style={titleStyle}>{course.title}</Text><Text numberOfLines={2} style={detailStyle}>{course.description}</Text><Text style={{ color: palette.green, fontWeight: '900' }}>{course.moduleCount} module{course.moduleCount === 1 ? '' : 's'} · {formatPrice(course.price, course.currency)}</Text></Pressable></Link>)}</ShopSection>
      <ShopSection title="Communautés" empty="Aucun groupe public.">{shop.groups.map((group) => <Link key={group.id} href={{ pathname: '/group/[id]', params: { id: group.id } } as unknown as Href} asChild><Pressable style={cardStyle}><Text selectable style={[titleStyle, { color: group.accent }]}>{group.name}</Text><Text selectable numberOfLines={2} style={detailStyle}>{group.description}</Text><Text selectable style={{ color: palette.muted, fontWeight: '800' }}>{group.memberCount} membre{group.memberCount === 1 ? '' : 's'}</Text></Pressable></Link>)}</ShopSection>
    </ScrollView>
  );
}

function ShopSection({ title, empty, children }: { title: string; empty: string; children: React.ReactNode }) { const hasChildren = Array.isArray(children) ? children.length > 0 : Boolean(children); return <View style={{ gap: 12 }}><Text selectable style={{ color: palette.ink, fontSize: 21, fontWeight: '900' }}>{title}</Text>{hasChildren ? children : <Text selectable style={{ color: palette.muted }}>{empty}</Text>}</View>; }
const cardStyle = { padding: 17, borderRadius: 21, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 7 } as const;
const titleStyle = { color: palette.ink, fontSize: 17, fontWeight: '900' } as const;
const detailStyle = { color: palette.muted, lineHeight: 20 } as const;
