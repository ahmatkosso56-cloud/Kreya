import { Link, router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { MentionSuggestions, MentionText, useMentionDraft, type MentionCandidate } from '@/components/community/mentions';
import { LoadingView, StateMessage } from '@/components/state-message';
import { Avatar } from '@/components/ui/avatar';
import { Pill } from '@/components/ui/pill';
import { layout, palette, softShadow } from '@/constants/kreya-theme';
import { useCommunities } from '@/hooks/use-communities';
import { useNowOnce } from '@/hooks/use-now';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import { communityApi } from '@/utils/community-api';
import { confirmAction } from '@/utils/confirm';
import { setPendingRoute } from '@/utils/home-route';
import { relativeTime } from '@/utils/relative-time';

export default function PostScreen() {
  const { id, groupId } = useLocalSearchParams<{ id: string; groupId: string }>();
  const { user } = useSession();
  const now = useNowOnce();
  const { groups, isLoading, error: loadError, reload, addComment, toggleLike, deletePost, blockUser } = useCommunities(groupId);
  const [comment, setComment] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Membres qu’on peut citer avec « @ » dans un commentaire.
  const [members, setMembers] = useState<MentionCandidate[]>([]);
  useRemoteLoad(communityApi.enabled && user && groupId ? `post-mentions.${groupId}` : null, () => communityApi.members(groupId), setMembers);
  const mentions = useMentionDraft(members, user?.id);
  const group = groups.find((item) => item.id === groupId);
  const post = group?.posts.find((item) => item.id === id);

  if ((!group || !post) && isLoading) return <LoadingView />;
  if (!group || !post) return <StateMessage title="Publication introuvable" message={loadError ?? 'Elle a peut-être été supprimée.'} actionLabel="Réessayer" onAction={reload} />;
  // L’auteur, le propriétaire et les modérateurs peuvent supprimer.
  const canModerate = group.ownerId === user?.id || post.authorId === user?.id || group.myRole === 'moderator';
  const isMember = !!user && (group.memberIds.includes(user.id) || group.ownerId === user.id);
  const liked = !!user && post.likedBy.includes(user.id);
  const ready = comment.trim().length >= 2;

  async function submitComment() {
    if (!ready) return;
    setError(null); setIsSending(true);
    try { await addComment(group!.id, post!.id, comment.trim(), mentions.mentionsIn(comment)); setComment(''); mentions.reset(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Commentaire impossible.'); }
    finally { setIsSending(false); }
  }

  async function remove() {
    setError(null);
    try {
      await deletePost(group!.id, post!.id);
      router.dismissTo({ pathname: '/group/[id]', params: { id: group!.id } });
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Suppression impossible.'); }
  }

  async function blockAuthor() {
    setError(null);
    try { await blockUser(post!.authorId); router.dismissTo({ pathname: '/group/[id]', params: { id: group!.id } }); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Blocage impossible.'); }
  }

  function signIn() {
    setPendingRoute({ pathname: '/post/[id]', params: { id: post!.id, groupId: group!.id } } as unknown as Href);
    router.push('/login');
  }

  const roleOf = (authorId: string) => authorId === group.ownerId ? <Pill label="ANIMATEUR" tone="green" /> : null;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, paddingBottom: 42, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: layout.maxWidth, gap: 18 }}>
        <Link href={{ pathname: '/group/[id]', params: { id: group.id } } as unknown as Href} asChild>
          <Pressable accessibilityRole="link" style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, backgroundColor: `${group.accent}18` }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: group.accent }} />
            <Text style={{ color: group.accent, fontSize: 13, fontWeight: '900' }}>{group.name}</Text>
          </Pressable>
        </Link>

        <View style={{ padding: 18, gap: 14, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: post.pinned ? palette.yellow : palette.line, boxShadow: softShadow }}>
          {post.pinned ? <Pill label="📌 ÉPINGLÉE" tone="yellow" /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={post.authorName} size={44} />
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>{post.authorName}</Text>
                {roleOf(post.authorId)}
              </View>
              <Text style={{ color: palette.muted, fontSize: 12 }}>{relativeTime(post.createdAt, now)}{post.editedAt ? ' · modifié' : ''}</Text>
            </View>
          </View>
          <MentionText content={post.content} mentions={post.mentions} userId={user?.id} style={{ color: palette.ink, fontSize: 16, lineHeight: 25 }} />
          {post.reactions?.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {post.reactions.map((reaction) => (
                <View key={reaction.emoji} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, borderWidth: 1, borderColor: palette.line }}>
                  <Text style={{ fontSize: 14 }}>{reaction.emoji}</Text>
                  <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '900' }}>{reaction.userIds.length}</Text>
                </View>
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Pressable accessibilityRole="button" accessibilityLabel={liked ? 'Retirer mon j’aime' : 'J’aime'} disabled={!isMember} onPress={() => void toggleLike(group.id, post.id).catch((caught) => setError(caught instanceof Error ? caught.message : 'Action impossible.'))} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99, backgroundColor: liked ? palette.peach : palette.sand }}>
              <Text style={{ color: liked ? palette.coral : palette.muted, fontWeight: '900' }}>{liked ? '♥' : '♡'} {post.likedBy.length}</Text>
            </Pressable>
            <View style={{ flex: 1 }} />
            {user && canModerate ? (
              <Pressable accessibilityRole="button" onPress={() => confirmAction({ title: 'Supprimer la publication ?', message: 'Cette action retirera aussi tous ses commentaires.', confirmLabel: 'Supprimer', onConfirm: () => void remove() })} style={{ padding: 6 }}>
                <Text style={{ color: palette.danger, fontSize: 13, fontWeight: '900' }}>Supprimer</Text>
              </Pressable>
            ) : null}
            {user && post.authorId !== user.id ? (
              <>
                <Link href={{ pathname: '/report-content', params: { targetType: 'community_post', targetId: post.id, title: post.content.slice(0, 80) } } as Href} asChild>
                  <Pressable accessibilityRole="button" style={{ padding: 6 }}><Text style={{ color: palette.danger, fontSize: 13, fontWeight: '900' }}>Signaler</Text></Pressable>
                </Link>
                <Pressable accessibilityRole="button" onPress={() => confirmAction({ title: `Bloquer ${post.authorName} ?`, message: 'Tu ne verras plus ses publications ni ses commentaires.', confirmLabel: 'Bloquer', onConfirm: () => void blockAuthor() })} style={{ padding: 6 }}>
                  <Text style={{ color: palette.muted, fontSize: 13, fontWeight: '900' }}>Bloquer</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </View>
        {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}

        <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>{post.comments.length ? `${post.comments.length} commentaire${post.comments.length === 1 ? '' : 's'}` : 'Aucun commentaire pour l’instant'}</Text>
        {post.comments.map((item) => (
          <View key={item.id} style={{ flexDirection: 'row', gap: 12 }}>
            <Avatar name={item.authorName} size={36} />
            <View style={{ flex: 1, gap: 6, padding: 14, borderRadius: 18, borderTopLeftRadius: 6, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text selectable style={{ color: palette.ink, fontSize: 13, fontWeight: '900' }}>{item.authorName}</Text>
                {roleOf(item.authorId)}
                <Text style={{ color: palette.muted, fontSize: 11 }}>{relativeTime(item.createdAt, now)}</Text>
              </View>
              <MentionText content={item.content} mentions={item.mentions} userId={user?.id} style={{ color: palette.ink, lineHeight: 21 }} />
              {user && item.authorId !== user.id ? <Link href={{ pathname: '/report-content', params: { targetType: 'community_comment', targetId: item.id, title: item.content.slice(0, 80) } } as Href} asChild><Pressable style={{ alignSelf: 'flex-start' }}><Text style={{ color: palette.muted, fontSize: 11, fontWeight: '800' }}>Signaler</Text></Pressable></Link> : null}
            </View>
          </View>
        ))}

        {isMember ? (
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
            <Avatar name={user?.name ?? 'Moi'} size={36} />
            <View style={{ flex: 1, padding: 12, gap: 10, borderRadius: 18, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
              <TextInput accessibilityLabel="Ajouter un commentaire" value={comment} onChangeText={setComment} placeholder="Écrire un commentaire… (@ pour citer)" placeholderTextColor="#8A958F" multiline style={{ minHeight: 48, color: palette.ink, fontSize: 15 }} />
              <MentionSuggestions suggestions={mentions.suggestionsFor(comment)} onPick={(candidate) => setComment((text) => mentions.pick(text, candidate))} />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: palette.muted, fontSize: 12 }}>+1 point par commentaire</Text>
                <Pressable accessibilityRole="button" onPress={() => void submitComment()} disabled={!ready || isSending} style={{ paddingHorizontal: 16, paddingVertical: 9, borderRadius: 99, backgroundColor: ready ? palette.coral : '#C8CECA' }}>
                  <Text style={{ color: palette.white, fontWeight: '900' }}>{isSending ? 'Envoi…' : 'Envoyer'}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : user ? (
          <Text selectable style={{ padding: 15, borderRadius: 18, backgroundColor: palette.sand, color: palette.muted, textAlign: 'center' }}>Rejoins la communauté pour participer à la discussion.</Text>
        ) : (
          <Pressable accessibilityRole="button" onPress={signIn} style={{ minHeight: 52, borderRadius: 16, backgroundColor: palette.coral, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: palette.white, fontSize: 15, fontWeight: '900' }}>Connecte-toi pour répondre</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}
