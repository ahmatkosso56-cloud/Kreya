import { Link, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { palette } from '@/constants/kreya-theme';
import { useSession } from '@/providers/session-provider';
import type { CatalogItemType } from '@/types/catalog';
import type { ReviewData } from '@/types/review';
import { reviewApi } from '@/utils/review-api';

export function ReviewSection({ type, itemId }: { type: CatalogItemType; itemId: string }) {
  const isSignedIn = Boolean(useSession().user);
  const [data, setData] = useState<ReviewData | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    void reviewApi.list(type, itemId, isSignedIn).then((next) => {
      if (!active) return;
      setData(next); setRating(next.myReview?.rating ?? 5); setComment(next.myReview?.comment ?? ''); setError(null);
    }).catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Avis indisponibles.'); }).finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [isSignedIn, itemId, reload, type]);

  async function save() {
    setIsSaving(true); setError(null);
    try { await reviewApi.save(type, itemId, rating, comment); setReload((value) => value + 1); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Enregistrement impossible.'); }
    finally { setIsSaving(false); }
  }

  async function remove() {
    setIsSaving(true); setError(null);
    try { await reviewApi.remove(type, itemId); setRating(5); setComment(''); setReload((value) => value + 1); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Suppression impossible.'); }
    finally { setIsSaving(false); }
  }

  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ gap: 4 }}><Text selectable style={{ color: palette.ink, fontSize: 20, fontWeight: '900' }}>Avis</Text><Text selectable style={{ color: palette.muted }}>{data?.count ?? 0} avis vérifié{data?.count === 1 ? '' : 's'}</Text></View>
        <Text selectable style={{ color: palette.coral, fontSize: 23, fontWeight: '900' }}>{data?.count ? `★ ${data.average.toFixed(1)}` : 'Nouveau'}</Text>
      </View>
      {isLoading ? <ActivityIndicator color={palette.green} /> : null}
      {data?.canReview ? (
        <View style={{ padding: 18, gap: 14, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
          <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>{data.myReview ? 'Modifier mon avis' : 'Donner mon avis'}</Text>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
            {[1, 2, 3, 4, 5].map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: rating === value }} accessibilityLabel={`${value} étoile${value === 1 ? '' : 's'}`} onPress={() => setRating(value)} style={{ padding: 5 }}><Text style={{ color: value <= rating ? palette.yellow : palette.line, fontSize: 30 }}>★</Text></Pressable>)}
          </View>
          <TextInput value={comment} onChangeText={setComment} multiline maxLength={1000} placeholder="Qu’est-ce qui t’a été utile ? (facultatif)" placeholderTextColor="#8A958F" style={{ minHeight: 100, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: palette.line, color: palette.ink, textAlignVertical: 'top' }} />
          <PrimaryButton label={isSaving ? 'Enregistrement…' : data.myReview ? 'Mettre à jour' : 'Publier mon avis'} onPress={() => void save()} disabled={isSaving} />
          {data.myReview ? <Pressable accessibilityRole="button" disabled={isSaving} onPress={() => void remove()} style={{ padding: 8 }}><Text style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>Supprimer mon avis</Text></Pressable> : null}
        </View>
      ) : !isLoading ? <Text selectable style={{ color: palette.muted, lineHeight: 20 }}>Accède à ce contenu pour pouvoir laisser un avis vérifié.</Text> : null}
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{error}</Text> : null}
      {data?.reviews.map((review) => <View key={review.id} style={{ padding: 16, gap: 7, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}><Text selectable style={{ flex: 1, color: palette.ink, fontWeight: '900' }}>{review.userName}{review.isMine ? ' · Moi' : ''}</Text><Text style={{ color: palette.coral, fontWeight: '900' }}>★ {review.rating}</Text></View>{review.comment ? <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>{review.comment}</Text> : null}{!review.isMine && isSignedIn ? <Link href={{ pathname: '/report-content', params: { targetType: 'review', targetId: review.id, title: review.comment || `Avis ${review.rating}/5` } } as Href} asChild><Pressable><Text style={{ color: palette.danger, fontSize: 11, fontWeight: '800' }}>Signaler cet avis</Text></Pressable></Link> : null}</View>)}
    </View>
  );
}
