import { Link, router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { LoadingView, StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { useCommunities } from '@/hooks/use-communities';
import { useSession } from '@/providers/session-provider';
import { confirmAction } from '@/utils/confirm';

export default function PostScreen() {
  const { id, groupId } = useLocalSearchParams<{ id: string; groupId: string }>();
  const { user } = useSession();
  const { groups, isLoading, error: loadError, reload, addComment, toggleLike, deletePost, blockUser } = useCommunities();
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const group = groups.find((item) => item.id === groupId);
  const post = group?.posts.find((item) => item.id === id);

  if ((!group || !post) && isLoading) return <LoadingView />;
  if (!group || !post) return <StateMessage title="Publication introuvable" message={loadError ?? 'Elle a peut-être été supprimée.'} actionLabel="Réessayer" onAction={reload} />;
  // L’auteur, le propriétaire et les modérateurs peuvent supprimer.
  const canModerate = group.ownerId === user?.id || post.authorId === user?.id || group.myRole === 'moderator';
  const canComment = !!user && group.memberIds.includes(user.id);
  const liked = !!user && post.likedBy.includes(user.id);

  async function submitComment() {
    if (comment.trim().length < 2) return;
    setError(null);
    try { await addComment(group!.id, post!.id, comment.trim()); setComment(''); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Commentaire impossible.'); }
  }

  async function remove() {
    setError(null);
    try {
      await deletePost(group!.id, post!.id);
      router.dismissTo({ pathname: '/group/[id]', params: { id: group!.id } });
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Suppression impossible.'); }
  }

  function confirmDelete() {
    confirmAction({ title: 'Supprimer la publication ?', message: 'Cette action retirera aussi tous ses commentaires.', confirmLabel: 'Supprimer', onConfirm: () => void remove() });
  }

  async function blockAuthor() {
    setError(null);
    try { await blockUser(post!.authorId); router.dismissTo({ pathname: '/group/[id]', params: { id: group!.id } }); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Blocage impossible.'); }
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 42 }}>
      <View style={{ padding: 18, borderRadius: 23, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 13 }}>
        <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>{post.authorName}</Text>
        <Text selectable style={{ color: palette.ink, fontSize: 16, lineHeight: 24 }}>{post.content}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Pressable onPress={() => void toggleLike(group.id, post.id).catch((caught) => setError(caught instanceof Error ? caught.message : 'Action impossible.'))} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, backgroundColor: liked ? palette.peach : palette.sand }}>
            <Text style={{ color: liked ? palette.coral : palette.muted, fontWeight: '900' }}>♥ {post.likedBy.length}</Text>
          </Pressable>
          {canModerate ? <Pressable onPress={confirmDelete}><Text style={{ color: palette.danger, fontSize: 12, fontWeight: '900' }}>Supprimer</Text></Pressable> : <View style={{ flexDirection: 'row', gap: 14 }}><Link href={{ pathname: '/report-content', params: { targetType: 'community_post', targetId: post.id, title: post.content.slice(0, 80) } } as Href} asChild><Pressable><Text style={{ color: palette.danger, fontSize: 12, fontWeight: '900' }}>Signaler</Text></Pressable></Link><Pressable onPress={() => confirmAction({ title: `Bloquer ${post.authorName} ?`, message: 'Tu ne verras plus ses publications ni ses commentaires.', confirmLabel: 'Bloquer', onConfirm: () => void blockAuthor() })}><Text style={{ color: palette.muted, fontSize: 12, fontWeight: '900' }}>Bloquer</Text></Pressable></View>}
        </View>
      </View>
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}

      {canComment ? (
        <View style={{ padding: 15, borderRadius: 21, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 10 }}>
          <TextInput accessibilityLabel="Ajouter un commentaire" value={comment} onChangeText={setComment} placeholder="Écrire un commentaire…" placeholderTextColor="#8A958F" multiline style={{ minHeight: 54, color: palette.ink }} />
          <Pressable onPress={() => void submitComment()} disabled={comment.trim().length < 2} style={{ alignSelf: 'flex-end', paddingHorizontal: 15, paddingVertical: 9, borderRadius: 13, backgroundColor: comment.trim().length >= 2 ? palette.coral : '#C8CECA' }}>
            <Text style={{ color: palette.white, fontWeight: '900' }}>Envoyer</Text>
          </Pressable>
        </View>
      ) : (
        <Text selectable style={{ padding: 15, borderRadius: 18, backgroundColor: palette.sand, color: palette.muted, textAlign: 'center' }}>
          Rejoins le groupe pour participer à la discussion.
        </Text>
      )}

      <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>{post.comments.length} commentaire{post.comments.length === 1 ? '' : 's'}</Text>
      {post.comments.map((item) => (
        <View key={item.id} style={{ flexDirection: 'row', gap: 11, padding: 15, borderRadius: 20, backgroundColor: palette.white }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: palette.blueSoft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: palette.blue, fontWeight: '900' }}>{item.authorName.charAt(0)}</Text></View>
          <View style={{ flex: 1, gap: 5 }}>
            <Text selectable style={{ color: palette.ink, fontSize: 13, fontWeight: '900' }}>{item.authorName}</Text>
            <Text selectable style={{ color: palette.ink, lineHeight: 21 }}>{item.content}</Text>
            {item.authorId !== user?.id ? <Link href={{ pathname: '/report-content', params: { targetType: 'community_comment', targetId: item.id, title: item.content.slice(0, 80) } } as Href} asChild><Pressable><Text style={{ color: palette.danger, fontSize: 11, fontWeight: '800' }}>Signaler</Text></Pressable></Link> : null}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
