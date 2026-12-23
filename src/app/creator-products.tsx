import { Image } from 'expo-image';
import { Link, type Href } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { formatPrice } from '@/data/mock-products';
import { useCreatorProducts } from '@/hooks/use-creator-products';
import { CreatorProduct } from '@/types/creator-product';
import { confirmAction, showMessage } from '@/utils/confirm';

function ProductRow({
  product,
  onTogglePublished,
  onRemove,
}: {
  product: CreatorProduct;
  onTogglePublished: () => void;
  onRemove: () => void;
}) {
  const needsFile = product.status === 'draft' && !product.attachment;

  return (
    <View
      style={{
        borderRadius: 24,
        borderCurve: 'continuous',
        backgroundColor: palette.white,
        borderWidth: 1,
        borderColor: palette.line,
        overflow: 'hidden',
      }}>
      <View style={{ flexDirection: 'row', gap: 14, padding: 15 }}>
        <View
          style={{
            width: 92,
            height: 92,
            borderRadius: 18,
            borderCurve: 'continuous',
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: palette.sand,
          }}>
          {product.coverUri ? (
            <Image source={{ uri: product.coverUri }} contentFit="cover" style={{ width: '100%', height: '100%' }} />
          ) : (
            <Text style={{ color: palette.coral, fontSize: 28, fontWeight: '900' }}>K</Text>
          )}
        </View>
        <View style={{ flex: 1, gap: 7 }}>
          <View
            style={{
              alignSelf: 'flex-start',
              paddingHorizontal: 9,
              paddingVertical: 5,
              borderRadius: 99,
              backgroundColor: product.status === 'published' ? palette.greenSoft : palette.peach,
            }}>
            <Text
              selectable
              style={{
                color: product.status === 'published' ? palette.green : palette.coral,
                fontSize: 10,
                fontWeight: '900',
              }}>
              {product.status === 'published' ? 'PUBLIÉ' : 'BROUILLON'}
            </Text>
          </View>
          <Text selectable numberOfLines={2} style={{ color: palette.ink, fontSize: 16, lineHeight: 21, fontWeight: '900' }}>
            {product.title}
          </Text>
          <Text selectable style={{ color: palette.muted, fontSize: 13, fontWeight: '700' }}>
            {product.isFree ? 'Gratuit' : formatPrice(product.price)} · {product.attachment ? 'Fichier prêt' : 'Sans fichier'}
          </Text>
          {needsFile ? (
            <Text selectable style={{ color: palette.danger, fontSize: 12, fontWeight: '800' }}>
              Ajoute un PDF ou ZIP avant la publication.
            </Text>
          ) : null}
        </View>
      </View>

      <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: palette.line }}>
        <Link href={{ pathname: '/edit-product/[id]', params: { id: product.id } } as unknown as Href} asChild>
          <Pressable style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: palette.blue, fontSize: 13, fontWeight: '900' }}>Modifier</Text>
          </Pressable>
        </Link>
        <View style={{ width: 1, backgroundColor: palette.line }} />
        <Pressable
          onPress={onTogglePublished}
          disabled={needsFile}
          style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', opacity: needsFile ? 0.5 : 1 }}>
          <Text style={{ color: needsFile ? palette.muted : palette.green, fontSize: 13, fontWeight: '900' }}>
            {product.status === 'published' ? 'Dépublier' : needsFile ? 'Fichier requis' : 'Publier'}
          </Text>
        </Pressable>
        <View style={{ width: 1, backgroundColor: palette.line }} />
        <Pressable onPress={onRemove} style={{ width: 72, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: palette.danger, fontSize: 13, fontWeight: '900' }}>Suppr.</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function CreatorProductsScreen() {
  const { products, isLoading, error, reload, togglePublished, removeProduct } = useCreatorProducts();
  const publishedCount = products.filter((product) => product.status === 'published').length;

  function handlePublish(product: CreatorProduct) {
    if (product.status === 'draft' && !product.attachment) {
      showMessage('Fichier manquant', 'Ajoute le PDF ou ZIP que le client recevra avant de publier ce produit.');
      return;
    }
    void togglePublished(product.id).catch((error) =>
      showMessage('Action impossible', error instanceof Error ? error.message : 'Réessaie plus tard.'),
    );
  }

  function confirmRemove(product: CreatorProduct) {
    confirmAction({
      title: `Supprimer « ${product.title} » ?`,
      message: 'Il ne sera plus en vente. Les clients qui l’ont déjà acheté gardent leur accès.',
      confirmLabel: 'Supprimer',
      onConfirm: () => void removeProduct(product.id).catch((caught) =>
        showMessage('Suppression impossible', caught instanceof Error ? caught.message : 'Réessaie plus tard.')),
    });
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 42 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1, padding: 16, borderRadius: 20, backgroundColor: palette.greenSoft, gap: 4 }}>
          <Text selectable style={{ color: palette.green, fontSize: 12, fontWeight: '800' }}>PRODUITS</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 25, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
            {products.length}
          </Text>
        </View>
        <View style={{ flex: 1, padding: 16, borderRadius: 20, backgroundColor: palette.blueSoft, gap: 4 }}>
          <Text selectable style={{ color: palette.blue, fontSize: 12, fontWeight: '800' }}>PUBLIÉS</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 25, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
            {publishedCount}
          </Text>
        </View>
      </View>

      <Link href="/create-product" asChild>
        <Pressable
          style={{
            minHeight: 54,
            borderRadius: 18,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: palette.coral,
          }}>
          <Text style={{ color: palette.white, fontSize: 15, fontWeight: '900' }}>＋ Créer un produit</Text>
        </Pressable>
      </Link>

      <View style={{ gap: 14 }}>
        {products.map((product) => (
          <ProductRow
            key={product.id}
            product={product}
            onTogglePublished={() => handlePublish(product)}
            onRemove={() => confirmRemove(product)}
          />
        ))}
        {!products.length && isLoading ? <LoadingView /> : null}
        {error ? <StateMessage title="Chargement impossible" message={error} actionLabel="Réessayer" onAction={reload} /> : null}
        {!products.length && !isLoading && !error ? (
          <View style={{ padding: 28, borderRadius: 24, backgroundColor: palette.sand, alignItems: 'center', gap: 10 }}>
            <Text style={{ fontSize: 38 }}>✦</Text>
            <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>Ton catalogue est vide</Text>
            <Text selectable style={{ textAlign: 'center', color: palette.muted, lineHeight: 21 }}>
              Ton premier produit peut être simple : un PDF utile, une bonne couverture et une promesse claire.
            </Text>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
