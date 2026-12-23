import * as WebBrowser from 'expo-web-browser';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { ProductCard } from '@/components/product-card';
import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { formatMoney } from '@/data/payment-countries';
import { products as demoProducts } from '@/data/mock-products';
import { useLibrary } from '@/hooks/use-library';
import { libraryApi, type LibraryCourse, type LibraryProduct } from '@/utils/library-api';

export default function LibraryScreen() {
  const { productIds, library, isLoading, error: loadError, reload } = useLibrary();
  const localPurchasedProducts = demoProducts.filter((product) => productIds.includes(product.id));
  const remoteProducts = library?.products ?? [];
  const remoteCourses = library?.courses ?? [];
  const hasRemoteLibrary = libraryApi.enabled && Boolean(library);
  const isEmpty = hasRemoteLibrary ? remoteProducts.length === 0 && remoteCourses.length === 0 : localPurchasedProducts.length === 0;
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function downloadProduct(productId: string) {
    setDownloadingId(productId);
    setError(null);
    try {
      const download = await libraryApi.createProductDownload(productId);
      if (process.env.EXPO_OS === 'web') globalThis.location.assign(download.url);
      else await WebBrowser.openBrowserAsync(download.url, { controlsColor: palette.green });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Téléchargement impossible.');
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 40 }}>
      <View style={{ gap: 7 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 30, fontWeight: '900' }}>
          Continue à avancer
        </Text>
        <Text selectable style={{ color: palette.muted, fontSize: 15, lineHeight: 22 }}>
          Tes achats, formations et ressources débloquées restent disponibles ici.
        </Text>
      </View>

      {error ? (
        <Text selectable accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800', textAlign: 'center' }}>
          {error}
        </Text>
      ) : null}

      {hasRemoteLibrary && !isEmpty ? (
        <View style={{ gap: 18 }}>
          {remoteProducts.length ? (
            <View style={{ gap: 12 }}>
              <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>Produits digitaux</Text>
              {remoteProducts.map((product) => (
                <RemoteProductCard
                  key={product.id}
                  product={product}
                  isDownloading={downloadingId === product.id}
                  onDownload={() => void downloadProduct(product.id)}
                />
              ))}
            </View>
          ) : null}

          {remoteCourses.length ? (
            <View style={{ gap: 12 }}>
              <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>Formations</Text>
              {remoteCourses.map((course) => <RemoteCourseCard key={course.id} course={course} />)}
            </View>
          ) : null}
        </View>
      ) : !hasRemoteLibrary && localPurchasedProducts.length ? (
        <View style={{ gap: 16 }}>
          {localPurchasedProducts.map((product) => (
            <View key={product.id} style={{ gap: 10 }}>
              <ProductCard product={product} />
              <Pressable
                accessibilityRole="button"
                onPress={() => void downloadProduct(product.id)}
                disabled={downloadingId === product.id}
                style={({ pressed }) => ({
                  opacity: pressed || downloadingId === product.id ? 0.75 : 1,
                  paddingVertical: 13,
                  borderRadius: 18,
                  backgroundColor: palette.greenSoft,
                  alignItems: 'center',
                })}>
                <Text style={{ color: palette.green, fontWeight: '900' }}>
                  {downloadingId === product.id ? 'Préparation du lien…' : 'Télécharger le fichier'}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : isLoading ? <LoadingView /> : loadError ? (
        <StateMessage title="Chargement impossible" message={loadError} actionLabel="Réessayer" onAction={reload} />
      ) : (
        <EmptyLibrary />
      )}
    </ScrollView>
  );
}

function RemoteProductCard({ product, isDownloading, onDownload }: { product: LibraryProduct; isDownloading: boolean; onDownload: () => void }) {
  return (
    <View style={{ padding: 16, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 13 }}>
        <View style={{ width: 58, height: 58, borderRadius: 18, backgroundColor: palette.sand, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: palette.coral, fontSize: 24, fontWeight: '900' }}>{product.title.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text selectable numberOfLines={1} style={{ color: palette.ink, fontSize: 17, fontWeight: '900' }}>{product.title}</Text>
          <Text selectable style={{ color: palette.muted, fontSize: 12 }}>Par {product.creatorName}</Text>
          <Text selectable style={{ color: palette.green, fontSize: 12, fontWeight: '900' }}>{product.price > 0 ? formatMoney(product.price, product.currency) : 'Gratuit'}</Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onDownload}
        disabled={isDownloading}
        style={({ pressed }) => ({
          opacity: pressed || isDownloading ? 0.75 : 1,
          paddingVertical: 13,
          borderRadius: 16,
          backgroundColor: palette.greenSoft,
          alignItems: 'center',
        })}>
        <Text style={{ color: palette.green, fontWeight: '900' }}>
          {isDownloading ? 'Préparation du lien…' : 'Télécharger le fichier'}
        </Text>
      </Pressable>
    </View>
  );
}

function RemoteCourseCard({ course }: { course: LibraryCourse }) {
  return (
    <View style={{ padding: 16, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 12 }}>
      <View style={{ gap: 5 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 17, fontWeight: '900' }}>{course.title}</Text>
        <Text selectable style={{ color: palette.muted, fontSize: 12 }}>Par {course.creatorName}</Text>
        <Text selectable style={{ color: palette.muted, fontSize: 12 }}>
          {course.moduleCount} module{course.moduleCount > 1 ? 's' : ''} · {course.lessonCount} leçon{course.lessonCount > 1 ? 's' : ''}
        </Text>
      </View>
      <Link href={{ pathname: '/course/[id]', params: { id: course.id } }} asChild>
        <Pressable accessibilityRole="button" style={{ paddingVertical: 13, borderRadius: 16, backgroundColor: palette.blueSoft, alignItems: 'center' }}>
          <Text style={{ color: palette.blue, fontWeight: '900' }}>Continuer la formation</Text>
        </Pressable>
      </Link>
    </View>
  );
}

function EmptyLibrary() {
  return (
    <View
      style={{
        alignItems: 'center',
        gap: 12,
        padding: 28,
        borderRadius: 26,
        backgroundColor: palette.sand,
      }}>
      <Text style={{ fontSize: 42 }}>▤</Text>
      <Text selectable style={{ color: palette.ink, fontSize: 20, fontWeight: '900' }}>
        Ta bibliothèque est vide
      </Text>
      <Text selectable style={{ textAlign: 'center', color: palette.muted, lineHeight: 21 }}>
        Explore la marketplace et ajoute ta première ressource.
      </Text>
      <Link href="/marketplace" asChild>
        <Pressable
          style={{
            marginTop: 4,
            paddingHorizontal: 18,
            paddingVertical: 13,
            borderRadius: 16,
            backgroundColor: palette.coral,
          }}>
          <Text style={{ color: palette.white, fontWeight: '900' }}>Explorer la marketplace</Text>
        </Pressable>
      </Link>
    </View>
  );
}
