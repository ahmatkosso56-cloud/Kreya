import type { KreyaUser, PublicUserRole } from '@/providers/session-provider';
import { apiEnabled, apiRequest } from '@/utils/api-client';

export type AuthResponse = { user: KreyaUser; accessToken: string; refreshToken: string };

export function hasRemoteAuth() { return apiEnabled; }

const post = <T,>(path: string, body: object) => apiRequest<T>(path, { method: 'POST', body: JSON.stringify(body), auth: false });

export const authApi = {
  login: (email: string, password: string) => post<AuthResponse>('/v1/auth/login', { email, password }),
  register: (name: string, email: string, password: string, role: PublicUserRole) => post<AuthResponse>('/v1/auth/register', { name, email, password, role }),
  logout: (refreshToken: string, pushToken?: string) => post<{ success: boolean }>('/v1/auth/logout', { refreshToken, pushToken }),
  async updateProfile(input: { name: string; phone?: string | null; avatarUrl?: string | null }) {
    return (await apiRequest<{ user: KreyaUser }>('/v1/auth/me', { method: 'PUT', body: JSON.stringify(input) })).user;
  },
  async activateCreator() {
    return (await apiRequest<{ user: KreyaUser }>('/v1/auth/activate-creator', { method: 'POST' })).user;
  },
  forgotPassword: (email: string) => post<{ accepted: true; resetToken?: string }>('/v1/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) => post<{ success: true }>('/v1/auth/reset-password', { token, password }),
  verifyEmail: (token: string) => post<{ success: true }>('/v1/auth/verify-email', { token }),
};
