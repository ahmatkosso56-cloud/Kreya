import { ApiError } from '@/server/api-error';

function toBase64(bytes: Uint8Array) {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

function fromBase64(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function encryptionKey(usage: 'encrypt' | 'decrypt') {
  const encodedKey = process.env.WALLET_ENCRYPTION_KEY;
  if (!encodedKey) throw new ApiError(503, 'ENCRYPTION_NOT_CONFIGURED', 'Chiffrement des retraits non configuré.');
  const rawKey = fromBase64(encodedKey);
  if (rawKey.length !== 32) throw new Error('invalid key length');
  return crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, [usage]);
}

export async function decryptSensitive(value: string) {
  try {
    const [version, iv, encrypted] = value.split('.');
    if (version !== 'v1' || !iv || !encrypted) throw new Error('unknown format');
    const key = await encryptionKey('decrypt');
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(iv) }, key, fromBase64(encrypted)));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, 'DECRYPTION_FAILED', 'Destination illisible : la clé de chiffrement a changé depuis la demande.');
  }
}

export async function encryptSensitive(value: string) {
  try {
    const key = await encryptionKey('encrypt');
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(value)));
    return `v1.${toBase64(iv)}.${toBase64(encrypted)}`;
  } catch {
    throw new ApiError(503, 'ENCRYPTION_NOT_CONFIGURED', 'Clé de chiffrement des retraits invalide.');
  }
}
