import * as WebBrowser from 'expo-web-browser';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { CreatorLink } from '@/components/creator-link';
import { PrimaryButton } from '@/components/primary-button';
import { ShareButton } from '@/components/share-button';
import { ReviewSection } from '@/components/review-section';
import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { formatPrice } from '@/data/mock-products';
import { useLibrary } from '@/hooks/use-library';
import { useFavorites } from '@/hooks/use-favorites';
import { useCatalogItem } from '@/hooks/use-catalog-item';
import { useSession } from '@/providers/session-provider';
import { analyticsApi } from '@/utils/analytics-api';
import { toProductCard } from '@/utils/catalog-card';
import { setPendingRoute } from '@/utils/home-route';
import { libraryApi } from '@/utils/library-api';

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const { item, isLoading, error: loadError, reload } = useCatalogItem('product', id);
  const { productIds, claimFreeProduct } = useLibrary();
  const { productIds: favoriteIds, toggle: toggleFavorite } = useFavorites();
  const [isClaiming, setIsClaiming] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isSignedIn = Boolean(user);
  useEffect(() => { if (id && isSignedIn && analyticsApi.enabled) void analyticsApi.trackView('product', id).catch(() => {}); }, [id, isSignedIn]);
  if (!item && isLoading) return <LoadingView />;
  if (!item) return <StateMessage icon="✦" title="Produit indisponible" message={loadError ?? 'Il n’est plus en vente.'} actionLabel="Réessayer" onAction={reload} />;
  const product = toProductCard(item);
  const isPurchased = productIds.includes(product.id);
  const isFavorite = favoriteIds.includes(product.id);

  function requireLogin() {
    if (user) return false;
    setPendingRoute({ pathname: '/product/[id]', params: { id: product.id } });
    router.push('/login');
    return true;
  }

  async function handlePurchase() {
    if (requireLogin()) return;
    if (isPurchased) {
      setIsDownloading(true); setError(null);
      try {
        const download = await libraryApi.createProductDownload(product.id);
        if (process.env.EXPO_OS === 'web') globalThis.location.assign(download.url);
        else await WebBrowser.openBrowserAsync(download.url, { controlsColor: palette.green });
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Téléchargement impossible.');
      } finally {
        setIsDownloading(false);
      }
      return;
    }
    if (product.price > 0) { router.push({ pathname: '/checkout/[productId]', params: { productId: product.id } } as unknown as Href); return; }
    setIsClaiming(true); setError(null);
    try { await claimFreeProduct(product.id); router.push('/library' as Href); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Obtention impossible.'); }
    finally { setIsClaiming(false); }
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 42 }}>
      <View
        style={{
          height: 250,
          borderRadius: 30,
          borderCurve: 'continuous',
          padding: 24,
          justifyContent: 'space-between',
          backgroundColor: product.softAccent,
          overflow: 'hidden',
        }}>
        <View
          style={{
            position: 'absolute',
            width: 170,
            height: 170,
            borderRadius: 85,
            backgroundColor: product.accent,
            opacity: 0.12,
            right: -20,
            bottom: -50,
          }}
        />
        {product.coverUri ? (
          <Image
            source={{ uri: product.coverUri }}
            contentFit="cover"
            style={{ position: 'absolute', width: '100%', height: '100%' }}
          />
        ) : null}
        <Text
          selectable
          style={{
            alignSelf: 'flex-start',
            color: product.accent,
            fontSize: 12,
            fontWeight: '900',
            backgroundColor: palette.white,
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 99,
          }}>
          {product.category.toUpperCase()}
        </Text>
        {!product.coverUri ? <Text style={{ alignSelf: 'center', fontSize: 82 }}>{product.emoji}</Text> : <View />}
        <Text
          selectable
          style={{
            alignSelf: 'flex-start',
            color: product.accent,
            fontSize: 13,
            fontWeight: '800',
            backgroundColor: palette.white,
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 99,
          }}>
          {item.reviewCount > 0 ? `★ ${item.ratingAverage.toFixed(1)} · ${item.reviewCount} avis` : 'Nouveau contenu'}
        </Text>
      </View>

      <View style={{ gap: 10 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 30, lineHeight: 36, fontWeight: '900' }}>
          {product.title}
        </Text>
        <CreatorLink name={item.creatorName} slug={item.creatorSlug} prefix="Créé par" />
      </View>

      <View style={{ height: 1, backgroundColor: palette.line }} />

      <View style={{ gap: 10 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '800' }}>
          Ce que tu vas obtenir
        </Text>
        <Text selectable style={{ color: palette.muted, fontSize: 16, lineHeight: 25 }}>
          {product.description}
        </Text>
      </View>

      <View style={{ gap: 12 }}>
        {[product.price === 0 ? 'Accès immédiat et gratuit' : 'Accès immédiat après l’achat', 'Fichier à télécharger quand tu veux', 'Disponible à vie dans ta bibliothèque'].map(
          (benefit) => (
            <View key={benefit} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: palette.greenSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ color: palette.green, fontWeight: '900' }}>✓</Text>
              </View>
              <Text selectable style={{ flex: 1, color: palette.ink, fontSize: 15 }}>
                {benefit}
              </Text>
            </View>
          ),
        )}
      </View>

      <View
        style={{
          gap: 14,
          padding: 18,
          borderRadius: 24,
          borderCurve: 'continuous',
          backgroundColor: palette.white,
          borderWidth: 1,
          borderColor: palette.line,
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text selectable style={{ color: palette.muted, fontSize: 14 }}>
            Prix total
          </Text>
          <Text selectable style={{ color: palette.ink, fontSize: 22, fontWeight: '900' }}>
            {formatPrice(product.price, item.currency)}
          </Text>
        </View>
        <PrimaryButton
          label={!user ? 'Se connecter pour l’obtenir' : isPurchased ? isDownloading ? 'Préparation du lien…' : 'Télécharger mon fichier' : product.price === 0 ? isClaiming ? 'Ajout…' : 'Obtenir gratuitement' : 'Acheter maintenant'}
          onPress={() => void handlePurchase()}
          disabled={isClaiming || isDownloading}
        />
        {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}
        <Pressable accessibilityRole="button" onPress={() => { if (!requireLogin()) void toggleFavorite(product.id).catch((caught) => setError(caught instanceof Error ? caught.message : 'Favori indisponible.')); }} style={{ padding: 6 }}>
          <Text style={{ textAlign: 'center', color: isFavorite ? palette.coral : palette.muted, fontSize: 13 }}>
            {isFavorite ? '♥ Retirer des favoris' : '♡ Ajouter aux favoris'}
          </Text>
        </Pressable>
        <ShareButton title={product.title} path={`/product/${product.id}`} />
      </View>
      {user ? <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/report-content', params: { targetType: 'product', targetId: product.id, title: product.title } } as Href)} style={{ padding: 12 }}><Text style={{ textAlign: 'center', color: palette.danger, fontWeight: '800' }}>Signaler ce produit</Text></Pressable> : null}
      <ReviewSection type="product" itemId={product.id} />
    </ScrollView>
  );
}
