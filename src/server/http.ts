import { verifyAccessToken } from '@/server/auth-security';
import { ApiError } from '@/server/api-error';
import { database } from '@/server/database';

export { ApiError } from '@/server/api-error';

const configuredOrigins = (process.env.CORS_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export function corsHeaders(request: Request) {
  const origin = request.headers.get('Origin');
  const allowedOrigin = origin && configuredOrigins.includes(origin) ? origin : configuredOrigins[0] ?? 'https://kreya.app';
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Idempotency-Key, X-Kreya-User, X-Kreya-Signature',
    Vary: 'Origin',
  };
}

export function json(request: Request, body: unknown, status = 200) {
  return Response.json(body, { status, headers: corsHeaders(request) });
}

export function options(request: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export function noContent(request: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export function errorResponse(request: Request, error: unknown) {
  if (error instanceof ApiError) return json(request, { code: error.code, message: error.message }, error.status);
  if (error instanceof SyntaxError) return json(request, { code: 'INVALID_BODY', message: 'Corps de requête invalide.' }, 400);
  // 22P02 : identifiant mal formé (ex. UUID invalide) envoyé par le client.
  if (error && typeof error === 'object' && 'code' in error && error.code === '22P02') return json(request, { code: 'INVALID_ID', message: 'Identifiant invalide.' }, 400);
  console.error('Unhandled API error', error);
  return json(request, { code: 'INTERNAL_ERROR', message: 'Une erreur interne est survenue.' }, 500);
}

export async function requireUser(request: Request) {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new ApiError(401, 'UNAUTHORIZED', 'Authentification requise.');
  const claims = await verifyAccessToken(token);
  // La base fait foi : une session révoquée ou un compte suspendu perd l’accès immédiatement.
  const rows = claims.sessionId ? await database()`
    SELECT u.role
    FROM auth_sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.id = ${claims.sessionId}
      AND s.user_id = ${claims.id}
      AND s.revoked_at IS NULL
      AND s.expires_at > now()
      AND u.status = 'active'
    LIMIT 1
  ` as { role: string }[] : [];
  if (!rows[0]) throw new ApiError(401, 'SESSION_REVOKED', 'Session expirée. Reconnecte-toi.');
  return { ...claims, role: rows[0].role };
}

/** Pages publiques : l’utilisateur connecté s’il envoie une session valide, sinon `null`. */
export async function optionalUser(request: Request) {
  if (!request.headers.get('Authorization')) return null;
  try { return await requireUser(request); } catch { return null; }
}
