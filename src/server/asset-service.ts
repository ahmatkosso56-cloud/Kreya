import { database } from '@/server/database';
import { ApiError } from '@/server/http';
import type { UploadKind } from '@/server/storage-service';

export async function assertOwnedAsset(userId: string, uri: string | null, kind: UploadKind) {
  if (!uri) return;
  const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL?.replace(/\/$/, '');
  const objectKey = uri.startsWith('r2://')
    ? uri.slice(5)
    : publicBaseUrl && uri.startsWith(`${publicBaseUrl}/`)
      ? uri.slice(publicBaseUrl.length + 1)
      : null;
  if (!objectKey) throw new ApiError(400, 'INVALID_ASSET', 'Référence de fichier cloud invalide.');
  const rows = await database()`SELECT id FROM uploads WHERE user_id = ${userId} AND object_key = ${objectKey} AND kind = ${kind} AND status = 'uploaded' LIMIT 1`;
  if (!rows[0]) throw new ApiError(403, 'ASSET_NOT_OWNED', 'Ce fichier ne peut pas être associé à ce contenu.');
}
