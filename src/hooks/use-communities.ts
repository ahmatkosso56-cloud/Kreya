import { demoGroups } from '@/data/demo-groups';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useStoredState } from '@/hooks/use-stored-state';
import { useSession } from '@/providers/session-provider';
import type { CommunityChannel, CommunityGroup, CommunityPost, GroupVisibility, Mention, ReactionEmoji } from '@/types/community';
import { communityApi } from '@/utils/community-api';
import { liveApi } from '@/utils/live-api';
import { safetyApi } from '@/utils/safety-api';

// Les groupes d’exemple ne servent qu’au mode sans serveur.
const INITIAL_GROUPS: CommunityGroup[] = communityApi.enabled ? [] : demoGroups;
const accents: Record<GroupVisibility, string> = { public: '#164C3A', private: '#3976C4', premium: '#8C4B84' };

/**
 * Communautés de l’utilisateur (ou du visiteur). La liste n’apporte qu’un aperçu des messages ;
 * avec `focusGroupId`, ce groupe est aussi chargé en entier, et l’aperçu ne l’écrase pas.
 */
export function useCommunities(focusGroupId?: string) {
  const { user } = useSession();
  const key = `kreya.groups.${user?.id ?? 'guest'}`;
  const [groups, setGroups] = useStoredState(key, INITIAL_GROUPS);
  // Les visiteurs lisent aussi les communautés ; écrire demande un compte.
  const remoteEnabled = communityApi.enabled && Boolean(user);
  const list = useRemoteLoad(communityApi.enabled ? key : null, () => communityApi.list(), (loaded: CommunityGroup[]) => setGroups((current) => loaded.map((group) => {
    const known = current.find((item) => item.id === group.id);
    return known?.detailed ? { ...group, posts: known.posts, detailed: true } : group;
  })));
  const detail = useRemoteLoad(communityApi.enabled && focusGroupId ? `${key}.detail.${focusGroupId}` : null, () => communityApi.get(focusGroupId!), (group: CommunityGroup) => setGroups((current) => {
    const known = current.find((item) => item.id === group.id);
    if (!known) return [group, ...current];
    // On garde les messages plus anciens déjà chargés avec « Voir les messages plus anciens ».
    const ids = new Set(group.posts.map((post) => post.id));
    const oldest = group.posts.filter((post) => !post.pinned).at(-1)?.createdAt;
    const older = known.detailed && oldest ? known.posts.filter((post) => !ids.has(post.id) && !post.pinned && post.createdAt < oldest) : [];
    return current.map((item) => item.id === group.id ? { ...group, posts: [...group.posts, ...older] } : item);
  }));
  const isLoading = list.isLoading || detail.isLoading;
  const error = detail.error ?? list.error;
  const reload = list.reload;
  const reloadGroup = detail.reload;

  const patchGroup = (groupId: string, update: (group: CommunityGroup) => CommunityGroup) =>
    setGroups((current) => current.map((group) => group.id === groupId ? update(group) : group));
  const patchPost = (groupId: string, postId: string, update: (post: CommunityPost) => CommunityPost) =>
    patchGroup(groupId, (group) => ({ ...group, posts: group.posts.map((post) => post.id === postId ? update(post) : post) }));

  async function createGroup(name: string, description: string, visibility: GroupVisibility, price = 0) {
    if (!user) return null;
    const group: CommunityGroup = remoteEnabled ? await communityApi.create(name, description, visibility, price) : {
      id: `group-${Date.now()}`,
      ownerId: user.id,
      name,
      description,
      visibility,
      accent: accents[visibility],
      memberIds: [user.id],
      joinRequested: false,
      joinRequests: [],
      posts: [],
      createdAt: new Date().toISOString(),
    };
    setGroups((current) => [group, ...current]);
    return group;
  }

  async function joinGroup(groupId: string) {
    if (!user) return;
    const status = remoteEnabled ? await communityApi.join(groupId) : 'joined';
    patchGroup(groupId, (group) => status === 'requested'
      ? { ...group, joinRequested: true }
      : { ...group, joinRequested: false, memberIds: [...new Set([...group.memberIds, user.id])] });
    // Les publications d’un groupe rejoint ne sont envoyées qu’à ses membres.
    if (status === 'joined' && remoteEnabled) { reload(); if (groupId === focusGroupId) reloadGroup(); }
  }

  async function leaveGroup(groupId: string) {
    if (!user) return;
    if (remoteEnabled) await communityApi.leave(groupId);
    patchGroup(groupId, (group) => ({ ...group, joinRequested: false, memberIds: group.memberIds.filter((id) => id !== user.id), posts: group.visibility === 'public' ? group.posts : [] }));
  }

  async function reviewRequest(groupId: string, userId: string, action: 'approve' | 'reject') {
    if (remoteEnabled) await communityApi.reviewRequest(groupId, userId, action);
    patchGroup(groupId, (group) => ({
      ...group,
      joinRequests: group.joinRequests.filter((request) => request.userId !== userId),
      memberIds: action === 'approve' ? [...new Set([...group.memberIds, userId])] : group.memberIds,
    }));
  }

  async function addPost(groupId: string, content: string, channelId: string | null = null, mentions: Mention[] = []) {
    if (!user) return;
    const post: CommunityPost = remoteEnabled ? await communityApi.addPost(groupId, content, channelId, mentions) : {
      id: `post-${Date.now()}`,
      authorId: user.id,
      authorName: user.name,
      content,
      createdAt: new Date().toISOString(),
      likedBy: [],
      comments: [],
      pinned: false,
      channelId,
      reactions: [],
      mentions,
    };
    patchGroup(groupId, (group) => ({ ...group, postCount: (group.postCount ?? group.posts.length) + 1, posts: [...group.posts.filter((item) => item.pinned), post, ...group.posts.filter((item) => !item.pinned)] }));
  }

  async function toggleLike(groupId: string, postId: string) {
    if (!user) return;
    const current = groups.find((group) => group.id === groupId)?.posts.find((post) => post.id === postId);
    const liked = remoteEnabled ? await communityApi.toggleLike(groupId, postId) : !current?.likedBy.includes(user.id);
    patchPost(groupId, postId, (post) => ({ ...post, likedBy: liked ? [...new Set([...post.likedBy, user.id])] : post.likedBy.filter((id) => id !== user.id) }));
  }

  async function addComment(groupId: string, postId: string, content: string, mentions: Mention[] = []) {
    if (!user) return;
    const comment = remoteEnabled ? await communityApi.addComment(groupId, postId, content, mentions) : {
      id: `comment-${Date.now()}`,
      authorId: user.id,
      authorName: user.name,
      content,
      createdAt: new Date().toISOString(),
      mentions,
    };
    patchPost(groupId, postId, (post) => ({ ...post, comments: [...post.comments, comment] }));
  }

  /** Épingle (ou détache) une publication : les épinglées restent en tête du fil. */
  async function setPinned(groupId: string, postId: string, pinned: boolean) {
    if (remoteEnabled) await liveApi.setPostPinned(groupId, postId, pinned);
    patchGroup(groupId, (group) => {
      const posts = group.posts.map((post) => post.id === postId ? { ...post, pinned } : post);
      return { ...group, posts: [...posts.filter((post) => post.pinned), ...posts.filter((post) => !post.pinned)] };
    });
  }

  /** Charge la page suivante de messages plus anciens ; renvoie s’il en reste. */
  async function loadOlder(groupId: string) {
    const group = groups.find((item) => item.id === groupId);
    const before = group?.posts.filter((post) => !post.pinned).at(-1)?.createdAt;
    if (!group || !before || !communityApi.enabled) return false;
    const page = await communityApi.olderPosts(groupId, before);
    patchGroup(groupId, (current) => {
      const ids = new Set(current.posts.map((post) => post.id));
      return { ...current, posts: [...current.posts, ...page.posts.filter((post) => !ids.has(post.id))] };
    });
    return page.hasMore;
  }

  /** Ajoute ou retire ma réaction emoji sur un message. */
  async function toggleReaction(groupId: string, postId: string, emoji: ReactionEmoji) {
    if (!user) return;
    if (remoteEnabled) {
      const reactions = await communityApi.react(groupId, postId, emoji);
      patchPost(groupId, postId, (post) => ({ ...post, reactions }));
      return;
    }
    patchPost(groupId, postId, (post) => {
      const current = post.reactions ?? [];
      const existing = current.find((item) => item.emoji === emoji);
      const userIds = existing?.userIds.includes(user.id) ? existing.userIds.filter((id) => id !== user.id) : [...(existing?.userIds ?? []), user.id];
      const reactions = existing ? current.map((item) => item.emoji === emoji ? { emoji, userIds } : item) : [...current, { emoji, userIds }];
      return { ...post, reactions: reactions.filter((item) => item.userIds.length) };
    });
  }

  async function createChannel(groupId: string, input: { name: string; emoji: string; staffOnly: boolean }) {
    const channel: CommunityChannel = remoteEnabled ? await communityApi.createChannel(groupId, input) : { id: `channel-${Date.now()}`, ...input, name: input.name.trim().toLocaleLowerCase('fr').replace(/\s+/g, '-') };
    patchGroup(groupId, (group) => ({ ...group, channels: [...(group.channels ?? []), channel] }));
    return channel;
  }

  /** Supprime un salon : ses messages repassent dans « général ». */
  async function deleteChannel(groupId: string, channelId: string) {
    if (remoteEnabled) await communityApi.deleteChannel(groupId, channelId);
    patchGroup(groupId, (group) => ({
      ...group,
      channels: (group.channels ?? []).filter((channel) => channel.id !== channelId),
      posts: group.posts.map((post) => post.channelId === channelId ? { ...post, channelId: null } : post),
    }));
  }

  /** L’auteur corrige son message. */
  async function editPost(groupId: string, postId: string, content: string, mentions: Mention[] = []) {
    const result = remoteEnabled ? await communityApi.editPost(groupId, postId, content, mentions) : { content, editedAt: new Date().toISOString(), mentions };
    patchPost(groupId, postId, (post) => ({ ...post, ...result }));
  }

  async function deletePost(groupId: string, postId: string) {
    if (remoteEnabled) await communityApi.deletePost(groupId, postId);
    patchGroup(groupId, (group) => ({ ...group, postCount: Math.max(0, (group.postCount ?? group.posts.length) - 1), posts: group.posts.filter((post) => post.id !== postId) }));
  }

  async function removeGroup(groupId: string) {
    if (remoteEnabled) await communityApi.remove(groupId);
    setGroups((current) => current.filter((group) => group.id !== groupId));
  }

  async function blockUser(blockedId: string) {
    if (!user || blockedId === user.id) return;
    if (remoteEnabled) await safetyApi.setBlocked(blockedId, true);
    setGroups((current) => current.filter((group) => group.ownerId !== blockedId).map((group) => ({
      ...group,
      posts: group.posts.filter((post) => post.authorId !== blockedId).map((post) => ({ ...post, comments: post.comments.filter((comment) => comment.authorId !== blockedId) })),
    })));
  }

  return { groups, isLoading, error, reload, reloadGroup, loadOlder, createGroup, joinGroup, leaveGroup, reviewRequest, addPost, toggleLike, toggleReaction, addComment, setPinned, createChannel, deleteChannel, editPost, deletePost, removeGroup, blockUser };
}
