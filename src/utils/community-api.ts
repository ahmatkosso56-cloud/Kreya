import type { CommunityBan, CommunityChannel, CommunityComment, CommunityGroup, CommunityMember, CommunityPost, GroupVisibility, Mention, PostReaction, ReactionEmoji } from '@/types/community';
import { apiEnabled, apiRequest as request } from '@/utils/api-client';

const mentionIds = (mentions: Mention[] = []) => mentions.map((mention) => mention.userId);

export const communityApi = {
  enabled: apiEnabled,
  async list() { return (await request<{ groups: CommunityGroup[] }>('/v1/groups')).groups; },
  async olderPosts(groupId: string, before: string) { return request<{ posts: CommunityPost[]; hasMore: boolean }>(`/v1/groups/${groupId}/posts?before=${encodeURIComponent(before)}`); },
  async get(groupId: string) { return (await request<{ group: CommunityGroup }>(`/v1/groups/${groupId}`)).group; },
  async create(name: string, description: string, visibility: GroupVisibility, price = 0) { return (await request<{ group: CommunityGroup }>('/v1/groups', { method: 'POST', body: JSON.stringify({ name, description, visibility, price }) })).group; },
  async join(groupId: string) { return (await request<{ status: 'joined' | 'requested' }>(`/v1/groups/${groupId}/join`, { method: 'POST' })).status; },
  leave(groupId: string) { return request<void>(`/v1/groups/${groupId}/join`, { method: 'DELETE' }); },
  reviewRequest(groupId: string, userId: string, action: 'approve' | 'reject') { return request<{ success: true }>(`/v1/groups/${groupId}/requests`, { method: 'POST', body: JSON.stringify({ userId, action }) }); },
  async addPost(groupId: string, content: string, channelId: string | null = null, mentions: Mention[] = []) { return (await request<{ post: CommunityPost }>(`/v1/groups/${groupId}/posts`, { method: 'POST', body: JSON.stringify({ content, channelId, mentions: mentionIds(mentions) }) })).post; },
  async react(groupId: string, postId: string, emoji: ReactionEmoji) { return (await request<{ reactions: PostReaction[] }>(`/v1/groups/${groupId}/posts/${postId}/reactions`, { method: 'POST', body: JSON.stringify({ emoji }) })).reactions; },
  async createChannel(groupId: string, input: { name: string; emoji: string; staffOnly: boolean }) { return (await request<{ channel: CommunityChannel }>(`/v1/groups/${groupId}/channels`, { method: 'POST', body: JSON.stringify(input) })).channel; },
  deleteChannel(groupId: string, channelId: string) { return request<{ success: true }>(`/v1/groups/${groupId}/channels/${channelId}`, { method: 'DELETE' }); },
  async members(groupId: string) { return (await request<{ members: CommunityMember[] }>(`/v1/groups/${groupId}/members`)).members; },
  setRole(groupId: string, userId: string, role: 'moderator' | 'member') { return request<{ success: true }>(`/v1/groups/${groupId}/members/${userId}`, { method: 'PATCH', body: JSON.stringify({ role }) }); },
  removeMember(groupId: string, userId: string, ban = false) { return request<{ success: true }>(`/v1/groups/${groupId}/members/${userId}${ban ? '?ban=1' : ''}`, { method: 'DELETE' }); },
  async bans(groupId: string) { return (await request<{ bans: CommunityBan[] }>(`/v1/groups/${groupId}/bans`)).bans; },
  unban(groupId: string, userId: string) { return request<{ success: true }>(`/v1/groups/${groupId}/bans/${userId}`, { method: 'DELETE' }); },
  async editPost(groupId: string, postId: string, content: string, mentions: Mention[] = []) { return (await request<{ post: { content: string; editedAt: string; mentions: Mention[] } }>(`/v1/groups/${groupId}/posts/${postId}`, { method: 'PATCH', body: JSON.stringify({ content, mentions: mentionIds(mentions) }) })).post; },
  async toggleLike(groupId: string, postId: string) { return (await request<{ liked: boolean }>(`/v1/groups/${groupId}/posts/${postId}/like`, { method: 'POST' })).liked; },
  async addComment(groupId: string, postId: string, content: string, mentions: Mention[] = []) { return (await request<{ comment: CommunityComment }>(`/v1/groups/${groupId}/posts/${postId}/comments`, { method: 'POST', body: JSON.stringify({ content, mentions: mentionIds(mentions) }) })).comment; },
  deletePost(groupId: string, postId: string) { return request<void>(`/v1/groups/${groupId}/posts/${postId}`, { method: 'DELETE' }); },
  remove(groupId: string) { return request<void>(`/v1/groups/${groupId}`, { method: 'DELETE' }); },
};
