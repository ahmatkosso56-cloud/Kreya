import { deleteAccount } from '@/server/account-service';
import { changePassword, listAuthSessions, requestEmailVerification, revokeAuthSession, verifyEmail } from '@/server/auth-service';
import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try { const user = await requireUser(request); return json(request, { sessions: await listAuthSessions(user.id, user.sessionId) }); }
  catch (error) { return errorResponse(request, error); }
}
export async function POST(request: Request) {
  try {
    const user = await requireUser(request); const body = await request.json() as { action?: string; token?: string; currentPassword?: string; nextPassword?: string; sessionId?: string; password?: unknown; confirmation?: unknown };
    if (body.action === 'request_verification') return json(request, await requestEmailVerification(user.id));
    if (body.action === 'verify_email') { if (!body.token) throw new ApiError(400, 'TOKEN_REQUIRED', 'Code requis.'); return json(request, { user: await verifyEmail(user.id, body.token) }); }
    if (body.action === 'change_password') { if (!body.currentPassword || !body.nextPassword) throw new ApiError(400, 'PASSWORDS_REQUIRED', 'Mots de passe requis.'); await changePassword(user.id, user.sessionId, body.currentPassword, body.nextPassword); return json(request, { success: true }); }
    if (body.action === 'revoke_session') { if (!body.sessionId) throw new ApiError(400, 'SESSION_REQUIRED', 'Session requise.'); await revokeAuthSession(user.id, user.sessionId, body.sessionId); return json(request, { success: true }); }
    if (body.action === 'delete_account') { await deleteAccount(user.id, body.password, body.confirmation); return json(request, { success: true }); }
    throw new ApiError(400, 'INVALID_SECURITY_ACTION', 'Action de sécurité invalide.');
  } catch (error) { return errorResponse(request, error); }
}
