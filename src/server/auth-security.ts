import { ApiError } from '@/server/api-error';

const encoder = new TextEncoder();
const PASSWORD_ITERATIONS = 210_000;

function toBase64Url(bytes: Uint8Array) {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(normalized);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function randomToken(size = 32) {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

async function hmacKey(secret: string, usage: KeyUsage[]) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, usage);
}

export async function hashPassword(password: string) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PASSWORD_ITERATIONS }, key, 256);
  return `pbkdf2_sha256$${PASSWORD_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(new Uint8Array(hash))}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [algorithm, iterationsValue, saltValue, hashValue] = stored.split('$');
  if (algorithm !== 'pbkdf2_sha256' || !iterationsValue || !saltValue || !hashValue) return false;
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const computed = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64Url(saltValue), iterations: Number(iterationsValue) }, key, 256));
  const expected = fromBase64Url(hashValue);
  if (computed.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < computed.length; index += 1) difference |= computed[index] ^ expected[index];
  return difference === 0;
}

export async function signAccessToken(user: { id: string; role: string }, sessionId: string) {
  const secret = process.env.AUTH_JWT_SECRET;
  if (!secret || secret.length < 32) throw new ApiError(503, 'AUTH_NOT_CONFIGURED', 'Secret JWT serveur invalide.');
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payload = toBase64Url(encoder.encode(JSON.stringify({ sub: user.id, role: user.role, sid: sessionId, iat: now, exp: now + 15 * 60, iss: 'kreya-api' })));
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret, ['sign']), encoder.encode(`${header}.${payload}`));
  return `${header}.${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifyAccessToken(token: string) {
  const secret = process.env.AUTH_JWT_SECRET;
  if (!secret || secret.length < 32) throw new ApiError(503, 'AUTH_NOT_CONFIGURED', 'Authentification serveur non configurée.');
  const parts = token.split('.');
  if (parts.length !== 3) throw new ApiError(401, 'INVALID_TOKEN', 'Jeton invalide.');
  try {
    const header = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0]))) as { alg?: string };
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[1]))) as { sub?: string; role?: string; sid?: string; exp?: number; iss?: string };
    const valid = await crypto.subtle.verify('HMAC', await hmacKey(secret, ['verify']), fromBase64Url(parts[2]), encoder.encode(`${parts[0]}.${parts[1]}`));
    if (!valid || header.alg !== 'HS256' || payload.iss !== 'kreya-api' || !payload.sub || !payload.exp || payload.exp * 1000 <= Date.now()) throw new Error('invalid token');
    return { id: payload.sub, role: payload.role, sessionId: payload.sid };
  } catch {
    throw new ApiError(401, 'INVALID_TOKEN', 'Jeton invalide ou expiré.');
  }
}

export function createRefreshToken() { return randomToken(48); }

export async function hashToken(token: string) {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(token))));
}
