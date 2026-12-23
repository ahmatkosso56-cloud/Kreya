import { Link, type Href } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import { formatPrice, Product } from '@/data/mock-products';

export function ProductCard({ product, featured = false, favorited = false, onToggleFavorite, href }: { product: Product; featured?: boolean; favorited?: boolean; onToggleFavorite?: () => void; href?: Href }) {
  return (
    <View style={{ width: featured ? 268 : '100%' }}>
      <Link href={href ?? { pathname: '/product/[id]', params: { id: product.id } }} asChild>
        <Pressable
        style={{
          width: '100%',
          backgroundColor: palette.white,
          borderRadius: 24,
          borderCurve: 'continuous',
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: palette.line,
        }}>
        <View
          style={{
            height: featured ? 150 : 122,
            backgroundColor: product.softAccent,
            padding: 18,
            justifyContent: 'space-between',
          }}>
          {product.coverUri ? (
            <Image
              source={{ uri: product.coverUri }}
              contentFit="cover"
              style={{ position: 'absolute', width: '100%', height: '100%' }}
            />
          ) : null}
          <View
            style={{
              alignSelf: 'flex-start',
              borderRadius: 99,
              backgroundColor: palette.white,
              paddingHorizontal: 10,
              paddingVertical: 6,
            }}>
            <Text selectable style={{ color: product.accent, fontSize: 11, fontWeight: '800' }}>
              {product.category.toUpperCase()}
            </Text>
          </View>
          {!product.coverUri ? <Text style={{ alignSelf: 'flex-end', fontSize: 44 }}>{product.emoji}</Text> : null}
        </View>
        <View style={{ padding: 16, gap: 8 }}>
          <Text
            selectable
            numberOfLines={2}
            style={{ color: palette.ink, fontSize: 16, lineHeight: 22, fontWeight: '800' }}>
            {product.title}
          </Text>
          <Text selectable style={{ color: palette.muted, fontSize: 13 }}>
            par {product.creator}
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text selectable style={{ color: palette.ink, fontSize: 15, fontWeight: '900' }}>
              {formatPrice(product.price, product.currency)}
            </Text>
            <Text selectable style={{ color: palette.muted, fontSize: 12 }}>
              {product.rating > 0 ? `★ ${product.rating.toFixed(1)}` : 'Nouveau'}
            </Text>
          </View>
        </View>
        </Pressable>
      </Link>
      {onToggleFavorite ? (
        <Pressable accessibilityLabel={favorited ? 'Retirer des favoris' : 'Ajouter aux favoris'} onPress={onToggleFavorite} style={{ position: 'absolute', right: 12, top: 12, width: 38, height: 38, borderRadius: 19, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: favorited ? palette.coral : palette.muted, fontSize: 20 }}>{favorited ? '♥' : '♡'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
