import type { ConversationSummary, ConversationThread, DirectMessage } from '@/types/message';
import { apiEnabled, apiRequest as request } from '@/utils/api-client';

export const messageApi = {
  enabled: apiEnabled,
  inbox() { return request<{ conversations: ConversationSummary[]; unreadTotal: number }>('/v1/messages'); },
  async findWith(userId: string) { return (await request<{ conversationId: string | null }>(`/v1/messages?with=${encodeURIComponent(userId)}`)).conversationId; },
  start(userId: string, content: string) { return request<{ conversationId: string; message: DirectMessage }>('/v1/messages', { method: 'POST', body: JSON.stringify({ userId, content }) }); },
  thread(id: string, before?: string) { return request<ConversationThread>(`/v1/messages/${id}${before ? `?before=${encodeURIComponent(before)}` : ''}`); },
  async reply(id: string, content: string) { return (await request<{ message: DirectMessage }>(`/v1/messages/${id}`, { method: 'POST', body: JSON.stringify({ content }) })).message; },
};
