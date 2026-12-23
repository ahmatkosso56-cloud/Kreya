import type { KreyaUser } from '@/providers/session-provider';
import { apiRequest } from '@/utils/api-client';

export type AuthSessionInfo = { id: string; deviceName: string; createdAt: string; lastUsedAt: string; expiresAt: string; current: boolean };
const action = <T,>(body: object) => apiRequest<T>('/v1/account-security', { method: 'POST', body: JSON.stringify(body) });
export const accountSecurityApi = {
  async sessions() { return (await apiRequest<{ sessions: AuthSessionInfo[] }>('/v1/account-security')).sessions; },
  requestVerification: () => action<{ accepted: true; alreadyVerified?: boolean; verificationToken?: string }>({ action: 'request_verification' }),
  verifyEmail: (token: string) => action<{ user: KreyaUser }>({ action: 'verify_email', token }),
  changePassword: (currentPassword: string, nextPassword: string) => action<{ success: true }>({ action: 'change_password', currentPassword, nextPassword }),
  revokeSession: (sessionId: string) => action<{ success: true }>({ action: 'revoke_session', sessionId }),
  deleteAccount: (password: string, confirmation: string) => action<{ success: true }>({ action: 'delete_account', password, confirmation }),
};
