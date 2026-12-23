import { Link, router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, Text, View } from 'react-native';

import { GroupAgenda } from '@/components/community/group-agenda';
import { GroupFeed } from '@/components/community/group-feed';
import { GroupLeaderboard } from '@/components/community/group-leaderboard';
import { GroupMembers } from '@/components/community/group-members';
import { ShareButton } from '@/components/share-button';
import { LoadingView, StateMessage } from '@/components/state-message';
import { AvatarStack } from '@/components/ui/avatar';
import { Pill } from '@/components/ui/pill';
import { visibilityLabels } from '@/constants/group-labels';
import { palette, softShadow } from '@/constants/kreya-theme';
import { formatMoney } from '@/data/payment-countries';
import { useCommunities } from '@/hooks/use-communities';
import { useNowOnce } from '@/hooks/use-now';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useStoredState } from '@/hooks/use-stored-state';
import { useSession } from '@/providers/session-provider';
import type { CommunityBan, CommunityChannel, CommunityLeaderboard, CommunityMember, CommunityPost, MemberRole } from '@/types/community';
import { ApiRequestError } from '@/utils/api-client';
import { communityApi } from '@/utils/community-api';
import { setPendingRoute } from '@/utils/home-route';
import { confirmAction } from '@/utils/confirm';
import { liveApi } from '@/utils/live-api';

type Tab = 'feed' | 'agenda' | 'leaderboard' | 'about';
const tabs: { value: Tab; label: string }[] = [
  { value: 'feed', label: 'Discussions' },
  { value: 'agenda', label: 'Agenda' },
  { value: 'leaderboard', label: 'Classement' },
  { value: 'about', label: 'Membres' },
];

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const now = useNowOnce();
  const { groups, isLoading, error: loadError, reload, reloadGroup, loadOlder, joinGroup, leaveGroup, reviewRequest, addPost, toggleLike, toggleReaction, setPinned, createChannel, deleteChannel, editPost, deletePost } = useCommunities(id);
  const [tab, setTab] = useState<Tab>('feed');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [levels, setLevels] = useState<Map<string, number>>(new Map());
  const [channel, setChannel] = useState<string | null>(null);
  const [members, setMembers] = useState<CommunityMember[] | null>(null);
  const [bans, setBans] = useState<CommunityBan[] | null>(null);
  const group = groups.find((item) => item.id === id);
  const isOwner = !!group && group.ownerId === user?.id;
  const isMember = !!user && !!group && group.memberIds.includes(user.id);
  const canRead = !!group && (group.visibility === 'public' || isMember || isOwner);
  const postCount = group?.posts.length ?? 0;
  // Niveaux des auteurs, affichés sur leurs avatars dans le fil.
  useRemoteLoad(liveApi.enabled && canRead && id ? `group-levels.${id}.${postCount}` : null, () => liveApi.leaderboard(id, 'all'), (board: CommunityLeaderboard) => setLevels(new Map(board.entries.map((entry) => [entry.userId, entry.level]))));
  const memberCount = group?.memberIds.length ?? 0;
  const membersLoad = useRemoteLoad(communityApi.enabled && canRead && id ? `group-members.${id}.${memberCount}` : null, () => communityApi.members(id), setMembers);
  const myRole: MemberRole | null = isOwner ? 'owner' : isMember ? group?.myRole ?? 'member' : null;
  const canModerate = myRole === 'owner' || myRole === 'moderator';
  const roles = new Map((members ?? []).map((member) => [member.userId, member.role]));
  useRemoteLoad(communityApi.enabled && canModerate && id ? `group-bans.${id}.${memberCount}` : null, () => communityApi.bans(id), setBans);

  // Non lus par salon : on retient, pour chaque salon, la date du dernier message vu.
  const [seen, setSeen] = useStoredState<Record<string, string>>(`kreya.channel-seen.${user?.id ?? 'guest'}.${id}`, {});
  const latest: Record<string, string> = {};
  const unread = new Map<string, number>();
  for (const post of group?.posts ?? []) {
    const key = post.channelId ?? 'general';
    if (!latest[key] || post.createdAt > latest[key]) latest[key] = post.createdAt;
    if (post.authorId !== user?.id && seen[key] && post.createdAt > seen[key]) unread.set(key, (unread.get(key) ?? 0) + 1);
  }
  const currentKey = channel ?? 'general';
  const latestSignature = JSON.stringify(latest);
  useEffect(() => {
    const latestByChannel = JSON.parse(latestSignature) as Record<string, string>;
    const next = { ...seen };
    let changed = false;
    for (const [key, value] of Object.entries(latestByChannel)) {
      // Première visite : rien n’est « non lu ». Salon ouvert : tout est lu.
      if ((!next[key] || key === currentKey) && next[key] !== value) { next[key] = value; changed = true; }
    }
    if (changed) setSeen(next);
  }, [latestSignature, currentKey, seen, setSeen]);

  // Le fil se met à jour tout seul tant que la page est ouverte et l’application au premier plan.
  useEffect(() => {
    if (!canRead) return;
    const timer = setInterval(() => { if (AppState.currentState === 'active') reloadGroup(); }, 20_000);
    return () => clearInterval(timer);
  }, [canRead, reloadGroup]);

  if (!group && isLoading) return <LoadingView />;
  if (!group) return <StateMessage icon="#" title="Groupe introuvable" message={loadError ?? 'Il a peut-être été supprimé.'} actionLabel="Réessayer" onAction={reload} />;
  const current = group;
  const voices = [...new Set(current.posts.map((post) => post.authorName))];
  // Sans compte : l’agenda (lives réservés aux membres) reste caché.
  const visibleTabs = canRead ? tabs.filter((item) => user || item.value !== 'agenda') : tabs.filter((item) => item.value === 'about');
  const activeTab = canRead ? tab : 'about';

  async function run(action: () => Promise<void>) {
    setIsBusy(true); setError(null);
    try { await action(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Action impossible.'); }
    finally { setIsBusy(false); }
  }

  const like = (postId: string) => void run(() => toggleLike(current.id, postId));
  const pin = (post: CommunityPost) => void run(() => setPinned(current.id, post.id, !post.pinned));
  const react = (postId: string, emoji: Parameters<typeof toggleReaction>[2]) => void run(() => toggleReaction(current.id, postId, emoji));
  const removeChannel = (item: CommunityChannel) => confirmAction({
    title: `Supprimer ${item.emoji} ${item.name} ?`,
    message: 'Ses messages repassent dans « général ».',
    confirmLabel: 'Supprimer',
    onConfirm: () => void run(async () => { await deleteChannel(current.id, item.id!); setChannel(null); }),
  });
  async function addChannel(input: { name: string; emoji: string; staffOnly: boolean }) {
    const created = await createChannel(current.id, input);
    setChannel(created.id);
  }
  async function changeRole(member: CommunityMember, role: 'moderator' | 'member') {
    await communityApi.setRole(current.id, member.userId, role);
    setMembers((list) => list?.map((item) => item.userId === member.userId ? { ...item, role } : item).sort((a, b) => ['owner', 'moderator', 'member'].indexOf(a.role) - ['owner', 'moderator', 'member'].indexOf(b.role)) ?? null);
  }
  async function removeFromGroup(member: CommunityMember, ban: boolean) {
    await communityApi.removeMember(current.id, member.userId, ban);
    setMembers((list) => list?.filter((item) => item.userId !== member.userId) ?? null);
    if (ban) setBans((list) => [{ userId: member.userId, name: member.name, bannedAt: new Date().toISOString() }, ...(list ?? [])]);
    reloadGroup();
  }
  async function liftBan(ban: CommunityBan) {
    await communityApi.unban(current.id, ban.userId);
    setBans((list) => list?.filter((item) => item.userId !== ban.userId) ?? null);
  }
  const removePost = (post: CommunityPost) => confirmAction({
    title: 'Supprimer ce message ?',
    message: 'Ses commentaires et réactions seront aussi supprimés.',
    confirmLabel: 'Supprimer',
    onConfirm: () => void run(() => deletePost(current.id, post.id)),
  });

  function signIn() {
    setPendingRoute({ pathname: '/group/[id]', params: { id: current.id } } as unknown as Href);
    router.push('/login');
  }

  const isPremium = current.visibility === 'premium';
  const accessPrice = formatMoney(current.price ?? 0, current.currency ?? 'XOF');
  const openCheckout = () => router.push({ pathname: '/checkout/[productId]', params: { productId: current.id, itemType: 'community' } } as unknown as Href);
  // Un accès déjà payé permet de revenir sans repayer ; sinon on ouvre le paiement.
  const joinPremium = () => {
    if (!current.hasPaidAccess) { openCheckout(); return; }
    void run(async () => {
      try { await joinGroup(current.id); }
      catch (caught) {
        if (caught instanceof ApiRequestError && caught.code === 'PREMIUM_ACCESS_REQUIRED') { openCheckout(); return; }
        throw caught;
      }
    });
  };

  function premiumCard() {
    return (
      <View style={{ padding: 18, gap: 12, borderRadius: 24, backgroundColor: '#F7EEF6', borderWidth: 1, borderColor: '#E7D2E4' }}>
        <Text style={{ color: '#8C4B84', fontSize: 12, fontWeight: '900' }}>COMMUNAUTÉ PREMIUM</Text>
        <Text selectable style={{ color: palette.ink, fontSize: 24, fontWeight: '900' }}>{accessPrice}</Text>
        <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>{current.hasPaidAccess ? 'Ton accès est déjà payé : tu peux revenir quand tu veux. ' : ''}Tu paies une fois et tu gardes l’accès : discussions, salons, classement et lives réservés aux membres{current.ownerName ? ` de ${current.ownerName}` : ''}.</Text>
        <Pressable accessibilityRole="button" disabled={isBusy} onPress={user ? joinPremium : signIn} style={({ pressed }) => ({ minHeight: 54, borderRadius: 18, backgroundColor: '#8C4B84', alignItems: 'center', justifyContent: 'center', opacity: isBusy || pressed ? 0.75 : 1 })}>
          <Text style={{ color: palette.white, fontSize: 16, fontWeight: '900' }}>{!user ? 'Me connecter pour rejoindre' : current.hasPaidAccess ? 'Revenir dans la communauté' : `Rejoindre · ${accessPrice}`}</Text>
        </Pressable>
        <Text style={{ color: palette.muted, fontSize: 12, textAlign: 'center' }}>Paiement sécurisé par Mobile Money ou carte.</Text>
      </View>
    );
  }

  function joinArea() {
    if (isMember || isOwner) return null;
    if (isPremium) return premiumCard();
    if (!user) {
      return (
        <View style={{ padding: 16, gap: 12, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
          <Text selectable style={{ color: palette.ink, fontSize: 16, fontWeight: '900', textAlign: 'center' }}>{current.visibility === 'public' ? 'Envie de participer ?' : 'Communauté sur demande'}</Text>
          <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>{current.visibility === 'public' ? 'Crée ton compte gratuit pour publier, réagir et rejoindre les lives.' : 'Connecte-toi pour demander à rejoindre et découvrir les discussions.'}</Text>
          <Pressable accessibilityRole="button" onPress={signIn} style={{ minHeight: 52, borderRadius: 16, backgroundColor: palette.coral, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: palette.white, fontSize: 16, fontWeight: '900' }}>Rejoindre la communauté</Text>
          </Pressable>
        </View>
      );
    }
    if (current.joinRequested) {
      return (
        <View style={{ padding: 16, borderRadius: 18, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 8 }}>
          <Text selectable style={{ color: palette.ink, textAlign: 'center', fontWeight: '800' }}>⏳ Demande envoyée. L’animateur doit l’accepter.</Text>
          <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => void run(() => leaveGroup(current.id))} style={{ padding: 6 }}><Text style={{ textAlign: 'center', color: palette.danger, fontWeight: '800' }}>Annuler ma demande</Text></Pressable>
        </View>
      );
    }
    return (
      <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => void run(() => joinGroup(current.id))} style={({ pressed }) => ({ minHeight: 56, borderRadius: 18, backgroundColor: palette.coral, alignItems: 'center', justifyContent: 'center', opacity: isBusy || pressed ? 0.7 : 1 })}>
        <Text style={{ color: palette.white, fontSize: 16, fontWeight: '900' }}>{current.visibility === 'private' ? 'Demander à rejoindre' : 'Rejoindre la communauté'}</Text>
      </Pressable>
    );
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 48 }}>
      <View style={{ borderRadius: 28, backgroundColor: current.accent, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, right: -60, top: -70, backgroundColor: 'rgba(255,255,255,0.12)' }} />
        <View style={{ position: 'absolute', width: 110, height: 110, borderRadius: 55, right: 70, bottom: -55, backgroundColor: 'rgba(255,255,255,0.08)' }} />
        <View style={{ padding: 22, gap: 12 }}>
          <Pill label={visibilityLabels[current.visibility].toLocaleUpperCase('fr')} tone="glass" />
          <Text selectable style={{ color: palette.white, fontSize: 28, lineHeight: 33, fontWeight: '900' }}>{current.name}</Text>
          <Text selectable numberOfLines={3} style={{ color: 'rgba(255,255,255,0.85)', lineHeight: 21 }}>{current.description}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {voices.length ? <AvatarStack names={voices} total={Math.max(voices.length, current.memberIds.length)} size={30} ring={current.accent} /> : null}
            <Text style={{ color: palette.white, fontSize: 13, fontWeight: '800' }}>{current.memberIds.length} membre{current.memberIds.length === 1 ? '' : 's'}</Text>
          </View>
        </View>
      </View>

      {joinArea()}

      {isOwner && current.joinRequests.length ? (
        <View style={{ padding: 16, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.yellow, gap: 12 }}>
          <Text selectable style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>Demandes d’adhésion ({current.joinRequests.length})</Text>
          {current.joinRequests.map((request) => (
            <View key={request.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text selectable style={{ color: palette.ink, fontWeight: '800' }}>{request.name}</Text>
                <Text selectable style={{ color: palette.muted, fontSize: 11 }}>{new Date(request.createdAt).toLocaleDateString('fr-FR')}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Refuser ${request.name}`} disabled={isBusy} onPress={() => void run(() => reviewRequest(current.id, request.userId, 'reject'))} style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 13, backgroundColor: palette.sand }}><Text style={{ color: palette.danger, fontWeight: '900' }}>Refuser</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Accepter ${request.name}`} disabled={isBusy} onPress={() => void run(() => reviewRequest(current.id, request.userId, 'approve'))} style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 13, backgroundColor: palette.green }}><Text style={{ color: palette.white, fontWeight: '900' }}>Accepter</Text></Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {error ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, textAlign: 'center', fontWeight: '800' }}>{error}</Text> : null}

      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 18, backgroundColor: palette.sand }}>
        {visibleTabs.map((item) => (
          <Pressable key={item.value} accessibilityRole="tab" accessibilityState={{ selected: activeTab === item.value }} onPress={() => setTab(item.value)} style={{ flexGrow: 1, flexBasis: 0, alignItems: 'center', paddingHorizontal: 4, paddingVertical: 11, borderRadius: 14, backgroundColor: activeTab === item.value ? palette.white : 'transparent', boxShadow: activeTab === item.value ? softShadow : undefined }}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: activeTab === item.value ? palette.ink : palette.muted, fontSize: 13, fontWeight: '900' }}>{item.label}</Text>
          </Pressable>
        ))}
      </View>

      {activeTab === 'feed' ? <GroupFeed group={current} userId={user?.id} userName={user?.name} canPost={isMember || isOwner} canModerate={canModerate} levels={levels} roles={roles} now={now} channel={channel} onChannel={setChannel} onCreateChannel={addChannel} onDeleteChannel={removeChannel} members={members ?? []} onPublish={(content, channelId, mentions) => addPost(current.id, content, channelId, mentions).catch((caught) => { setError(caught instanceof Error ? caught.message : 'Publication impossible.'); throw caught; })} onLike={like} onReact={react} onPin={pin} onEdit={(post, content, mentions) => editPost(current.id, post.id, content, mentions)} onDelete={removePost} unread={unread} hasOlder={(current.postCount ?? 0) > current.posts.length} onLoadOlder={async () => { await loadOlder(current.id); }} /> : null}
      {activeTab === 'agenda' ? <GroupAgenda groupId={current.id} isOwner={isOwner} /> : null}
      {activeTab === 'leaderboard' ? <GroupLeaderboard groupId={current.id} userId={user?.id} /> : null}
      {activeTab === 'about' ? (
        <View style={{ gap: 14 }}>
          {!canRead ? (
            <View style={{ padding: 24, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 34 }}>🔒</Text>
              <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>Contenu réservé aux membres</Text>
              <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>{isPremium ? 'Discussions, salons, lives et classement s’ouvrent dès que tu as rejoint la communauté.' : 'Discussions, lives et classement s’ouvrent dès que l’animateur accepte ta demande.'}</Text>
            </View>
          ) : null}
          <View style={{ padding: 18, gap: 10, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
            <Text style={{ color: palette.ink, fontSize: 17, fontWeight: '900' }}>À propos</Text>
            <Text selectable style={{ color: palette.muted, fontSize: 15, lineHeight: 23 }}>{current.description}</Text>
            <Text selectable style={{ color: palette.muted }}>Créée le {new Date(current.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</Text>
          </View>
          {canRead ? <GroupMembers members={members} userId={user?.id} myRole={myRole} isLoading={membersLoad.isLoading} error={membersLoad.error} onRetry={membersLoad.reload} onSetRole={changeRole} onRemove={removeFromGroup} bans={canModerate ? bans : null} onUnban={liftBan} /> : null}
          <View style={{ padding: 18, gap: 8, borderRadius: 22, backgroundColor: palette.sand }}>
            <Text style={{ color: palette.ink, fontWeight: '900' }}>Ici, chacun progresse</Text>
            <Text selectable style={{ color: palette.muted, lineHeight: 21 }}>Chaque publication, commentaire et encouragement rapporte des points. Les niveaux montrent qui fait vivre la communauté.</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
            <ShareButton title={current.name} path={`/group/${current.id}`} label="Inviter" />
          </View>
          {user && !isOwner ? <Link href={{ pathname: '/report-content', params: { targetType: 'community_group', targetId: current.id, title: current.name } } as Href} asChild><Pressable style={{ padding: 10 }}><Text style={{ textAlign: 'center', color: palette.danger, fontWeight: '800' }}>Signaler ce groupe</Text></Pressable></Link> : null}
          {isMember && !isOwner ? (
            <Pressable accessibilityRole="button" disabled={isBusy} onPress={() => confirmAction({ title: `Quitter « ${current.name} » ?`, message: current.visibility === 'private' ? 'Il faudra refaire une demande pour revenir.' : undefined, confirmLabel: 'Quitter', onConfirm: () => void run(() => leaveGroup(current.id)) })} style={{ padding: 10 }}>
              <Text style={{ textAlign: 'center', color: palette.muted, fontWeight: '800' }}>Quitter la communauté</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}
