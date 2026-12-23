import type { BlockedUser, ReportReason, ReportTargetType } from '@/types/safety';
import { apiRequest as request } from '@/utils/api-client';

export const safetyApi = {
  report: (targetType: ReportTargetType, targetId: string, reason: ReportReason, details: string) => request<{ status: string; reportCount: number }>('/v1/content-reports', { method: 'POST', body: JSON.stringify({ targetType, targetId, reason, details }) }),
  async listBlocked() { return (await request<{ users: BlockedUser[] }>('/v1/user-blocks')).users; },
  setBlocked: (userId: string, blocked: boolean) => request<{ success: true }>('/v1/user-blocks', { method: 'POST', body: JSON.stringify({ userId, blocked }) }),
};
