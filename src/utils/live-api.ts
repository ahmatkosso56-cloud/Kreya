import type { CommunityLeaderboard } from '@/types/community';
import type { CreatorLive, LiveEvent, LiveInput } from '@/types/live';
import { apiEnabled, apiRequest } from '@/utils/api-client';

export const liveApi = {
  enabled: apiEnabled,
  async list(scope: 'upcoming' | 'registered' = 'upcoming') { return (await apiRequest<{ lives: LiveEvent[] }>(`/v1/lives${scope === 'registered' ? '?scope=registered' : ''}`)).lives; },
  async get(id: string) { return (await apiRequest<{ live: LiveEvent }>(`/v1/lives/${encodeURIComponent(id)}`)).live; },
  async register(id: string) { return (await apiRequest<{ live: LiveEvent }>(`/v1/lives/${encodeURIComponent(id)}/registration`, { method: 'POST' })).live; },
  async unregister(id: string) { return (await apiRequest<{ live: LiveEvent }>(`/v1/lives/${encodeURIComponent(id)}/registration`, { method: 'DELETE' })).live; },
  async communityLives(groupId: string) { return (await apiRequest<{ lives: LiveEvent[] }>(`/v1/groups/${encodeURIComponent(groupId)}/lives`)).lives; },
  async leaderboard(groupId: string, period: CommunityLeaderboard['period']) { return (await apiRequest<{ leaderboard: CommunityLeaderboard }>(`/v1/groups/${encodeURIComponent(groupId)}/leaderboard?period=${period}`)).leaderboard; },
  setPostPinned(groupId: string, postId: string, pinned: boolean) { return apiRequest<{ success: true }>(`/v1/groups/${encodeURIComponent(groupId)}/posts/${encodeURIComponent(postId)}`, { method: 'PATCH', body: JSON.stringify({ pinned }) }); },
  creator: {
    async list() { return (await apiRequest<{ lives: CreatorLive[] }>('/v1/creator/lives')).lives; },
    async get(id: string) { return (await apiRequest<{ live: CreatorLive }>(`/v1/creator/lives/${encodeURIComponent(id)}`)).live; },
    async create(input: LiveInput) { return (await apiRequest<{ live: CreatorLive }>('/v1/creator/lives', { method: 'POST', body: JSON.stringify(input) })).live; },
    async update(id: string, input: LiveInput) { return (await apiRequest<{ live: CreatorLive }>(`/v1/creator/lives/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) })).live; },
    cancel(id: string) { return apiRequest<{ paidRegistrations: number }>(`/v1/creator/lives/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ action: 'cancel' }) }); },
    async setReplay(id: string, replayUrl: string) { return (await apiRequest<{ live: CreatorLive }>(`/v1/creator/lives/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ action: 'replay', replayUrl }) })).live; },
  },
};
