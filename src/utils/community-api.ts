import type { CommunityComment, CommunityGroup, CommunityPost, GroupVisibility } from '@/types/community';
import { apiEnabled, apiRequest as request } from '@/utils/api-client';

export const communityApi = {
  enabled: apiEnabled,
  async list() { return (await request<{ groups: CommunityGroup[] }>('/v1/groups')).groups; },
  async create(name: string, description: string, visibility: GroupVisibility) { return (await request<{ group: CommunityGroup }>('/v1/groups', { method: 'POST', body: JSON.stringify({ name, description, visibility }) })).group; },
  async join(groupId: string) { return (await request<{ status: 'joined' | 'requested' }>(`/v1/groups/${groupId}/join`, { method: 'POST' })).status; },
  leave(groupId: string) { return request<void>(`/v1/groups/${groupId}/join`, { method: 'DELETE' }); },
  reviewRequest(groupId: string, userId: string, action: 'approve' | 'reject') { return request<{ success: true }>(`/v1/groups/${groupId}/requests`, { method: 'POST', body: JSON.stringify({ userId, action }) }); },
  async addPost(groupId: string, content: string) { return (await request<{ post: CommunityPost }>(`/v1/groups/${groupId}/posts`, { method: 'POST', body: JSON.stringify({ content }) })).post; },
  async toggleLike(groupId: string, postId: string) { return (await request<{ liked: boolean }>(`/v1/groups/${groupId}/posts/${postId}/like`, { method: 'POST' })).liked; },
  async addComment(groupId: string, postId: string, content: string) { return (await request<{ comment: CommunityComment }>(`/v1/groups/${groupId}/posts/${postId}/comments`, { method: 'POST', body: JSON.stringify({ content }) })).comment; },
  deletePost(groupId: string, postId: string) { return request<void>(`/v1/groups/${groupId}/posts/${postId}`, { method: 'DELETE' }); },
  remove(groupId: string) { return request<void>(`/v1/groups/${groupId}`, { method: 'DELETE' }); },
};
