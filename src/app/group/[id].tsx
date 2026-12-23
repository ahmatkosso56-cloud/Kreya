import { Link, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { LoadingView, StateMessage } from '@/components/state-message';
import { visibilityLabels } from '@/constants/group-labels';
import { palette } from '@/constants/kreya-theme';
import { useCommunities } from '@/hooks/use-communities';
import { useSession } from '@/providers/session-provider';
import { confirmAction } from '@/utils/confirm';

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const { groups, isLoading, error: loadError, reload, joinGroup, leaveGroup, reviewRequest, addPost, toggleLike } = useCommunities();
  const [isBusy, setIsBusy] = useState(false);
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);
  const group = groups.find((item) => item.id === id);

  if (!group && isLoading) return <LoadingView />;
  if (!group) return <StateMessage icon="#" title="Groupe introuvable" message={loadError ?? 'Il a peut-être été supprimé.'} actionLabel="Réessayer" onAction={reload} />;
  const isOwner = group.ownerId === user?.id;
  const isMember = !!user && group.memberIds.includes(user.id);
  const canRead = group.visibility === 'public' || isMember || isOwner;

  async function publish() {
    if (content.trim().length < 2) return;
    setError(null);
    try { await addPost(group!.id, content.trim()); setContent(''); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Publication impossible.'); }
  }

  async function run(action: () => Promise<void>) {
    setIsBusy(true);
    setError(null);
    try { await action(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Action impossible.'); }
    finally { setIsBusy(false); }
  }

  async function like(postId: string) {
    setError(null);
    try { await toggleLike(group!.id, postId); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Action impossible.'); }
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 42 }}>
      <View style={{ padding: 22, borderRadius: 26, backgroundColor: group.accent, gap: 11 }}>
        <Text selectable style={{ color: 'rgba(255,255,255,0.72)', fontSize: 12, fontWeight: '900' }}>{visibilityLabels[group.visibility].toUpperCase()}</Text>
        <Text selectable style={{ color: palette.white, fontSize: 27, lineHeight: 32, fontWeight: '900' }}>{group.name}</Text>
        <Text selectable style={{ color: 'rgba(255,255,255,0.82)', lineHeight: 21 }}>{group.description}</Text>
        <Text selectable style={{ color: palette.white, fontSize: 12, fontWeight: '800' }}>{group.memberIds.length} membre{group.memberIds.length === 1 ? '' : 's'}</Text>
      </View>
      {!isOwner ? <Link href={{ pathname: '/report-content', params: { targetType: 'community_group', targetId: group.id, title: group.name } } as Href} asChild><Pressable style={{ padding: 10 }}><Text style={{ textAlign: 'center', color: palette.danger, fontWeight: '800' }}>Signaler ce groupe</Text></Pressable></Link> : null}

      {!isMember && !isOwner ? (
        group.visibility === 'premium' ? (
          <Text selectable style={{ padding: 16, borderRadius: 18, backgroundColor: palette.sand, color: palette.muted, textAlign: 'center', lineHeight: 21 }}>L’abonnement aux groupes premium arrive bientôt.</Text>
        ) : group.joinRequested ? (
          <View style={{ padding: 16, borderRadius: 18, backgroundColor: palette.sand, gap: 8 }}>
            <Text selectable style={{ color: palette.ink, textAlign: 'center', fontWeight: '800' }}>Demande envoyée. Le propriétaire du groupe doit l’accepter.</Text>
            <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => void run(() => leaveGroup(group.id))} style={{ padding: 6 }}><Text style={{ textAlign: 'center', color: palette.danger, fontWeight: '800' }}>Annuler ma demande</Text></Pressable>
          </View>
        ) : (
          <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => void run(() => joinGroup(group.id))} style={{ minHeight: 54, borderRadius: 18, backgroundColor: palette.coral, alignItems: 'center', justifyContent: 'center', opacity: isBusy ? 0.6 : 1 }}>
            <Text style={{ color: palette.white, fontWeight: '900' }}>{group.visibility === 'private' ? 'Demander à rejoindre' : 'Rejoindre le groupe'}</Text>
          </Pressable>
        )
      ) : null}
      {isOwner && group.joinRequests.length ? (
        <View style={{ padding: 16, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 12 }}>
          <Text selectable style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>Demandes d’adhésion ({group.joinRequests.length})</Text>
          {group.joinRequests.map((request) => (
            <View key={request.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text selectable style={{ color: palette.ink, fontWeight: '800' }}>{request.name}</Text>
                <Text selectable style={{ color: palette.muted, fontSize: 11 }}>{new Date(request.createdAt).toLocaleDateString('fr-FR')}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Refuser ${request.name}`} disabled={isBusy} onPress={() => void run(() => reviewRequest(group.id, request.userId, 'reject'))} style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 13, backgroundColor: palette.sand }}><Text style={{ color: palette.danger, fontWeight: '900' }}>Refuser</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Accepter ${request.name}`} disabled={isBusy} onPress={() => void run(() => reviewRequest(group.id, request.userId, 'approve'))} style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 13, backgroundColor: palette.green }}><Text style={{ color: palette.white, fontWeight: '900' }}>Accepter</Text></Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}

      {!canRead ? (
        <View style={{ padding: 28, borderRadius: 24, backgroundColor: palette.sand, alignItems: 'center', gap: 10 }}>
          <Text style={{ fontSize: 36 }}>🔒</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>Contenu réservé aux membres</Text>
          <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>Deviens membre pour voir les publications et participer aux échanges.</Text>
        </View>
      ) : (
        <>
          {isMember || isOwner ? (
            <View style={{ padding: 15, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 10 }}>
              <TextInput
                accessibilityLabel="Nouvelle publication"
                value={content}
                onChangeText={setContent}
                placeholder="Partage une idée, une question ou une victoire…"
                placeholderTextColor="#8A958F"
                multiline
                textAlignVertical="top"
                style={{ minHeight: 76, color: palette.ink, fontSize: 15 }}
              />
              <Pressable onPress={() => void publish()} disabled={content.trim().length < 2} style={{ alignSelf: 'flex-end', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 14, backgroundColor: content.trim().length >= 2 ? palette.coral : '#C8CECA' }}>
                <Text style={{ color: palette.white, fontWeight: '900' }}>Publier</Text>
              </Pressable>
            </View>
          ) : null}

          {group.posts.map((post) => {
            const liked = !!user && post.likedBy.includes(user.id);
            return (
              <View key={post.id} style={{ padding: 17, borderRadius: 23, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 12 }}>
                {post.pinned ? <Text selectable style={{ color: palette.coral, fontSize: 11, fontWeight: '900' }}>📌 PUBLICATION ÉPINGLÉE</Text> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: palette.yellow, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: palette.ink, fontWeight: '900' }}>{post.authorName.charAt(0)}</Text></View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>{post.authorName}</Text>
                    <Text selectable style={{ color: palette.muted, fontSize: 11 }}>{new Date(post.createdAt).toLocaleDateString('fr-FR')}</Text>
                  </View>
                </View>
                <Text selectable style={{ color: palette.ink, fontSize: 15, lineHeight: 23 }}>{post.content}</Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable onPress={() => void like(post.id)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, backgroundColor: liked ? palette.peach : palette.sand }}>
                    <Text style={{ color: liked ? palette.coral : palette.muted, fontSize: 12, fontWeight: '900' }}>♥ {post.likedBy.length}</Text>
                  </Pressable>
                  <Link href={{ pathname: '/post/[id]', params: { id: post.id, groupId: group.id } } as unknown as Href} asChild>
                    <Pressable style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, backgroundColor: palette.blueSoft }}>
                      <Text style={{ color: palette.blue, fontSize: 12, fontWeight: '900' }}>Commenter · {post.comments.length}</Text>
                    </Pressable>
                  </Link>
                </View>
              </View>
            );
          })}
          {!group.posts.length ? (
            <View style={{ padding: 28, borderRadius: 23, backgroundColor: palette.sand, alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 34 }}>✦</Text>
              <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>Lance la première discussion</Text>
            </View>
          ) : null}
        </>
      )}
      {isMember && !isOwner ? (
        <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => confirmAction({ title: `Quitter « ${group.name} » ?`, message: group.visibility === 'private' ? 'Il faudra refaire une demande pour revenir.' : undefined, confirmLabel: 'Quitter', onConfirm: () => void run(() => leaveGroup(group.id)) })} style={{ padding: 12 }}>
          <Text style={{ textAlign: 'center', color: palette.muted, fontWeight: '800' }}>Quitter le groupe</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
