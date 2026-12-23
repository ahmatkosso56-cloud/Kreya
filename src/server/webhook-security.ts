import { ApiError } from '@/server/api-error';

function hex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Comparaison en temps constant. Un secret non configuré ne correspond jamais. */
export function secretsMatch(expected: string | undefined, received: string | null | undefined) {
  if (!expected || !received || expected.length !== received.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) difference |= expected.charCodeAt(index) ^ received.charCodeAt(index);
  return difference === 0;
}

export async function verifyHmacSignature(secret: string | undefined, rawBody: string, signature: string | null) {
  if (!secret || !signature) throw new ApiError(401, 'INVALID_SIGNATURE', 'Signature webhook manquante.');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody)));
  if (!secretsMatch(expected, signature)) throw new ApiError(401, 'INVALID_SIGNATURE', 'Signature webhook invalide.');
}
