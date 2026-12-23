import type { ProductAttachment } from '@/types/creator-product';
import { apiRequest } from '@/utils/api-client';
import { localFileSize, putFile } from '@/utils/file-transfer';

type UploadKind = 'cover' | 'product_file' | 'lesson_video';
type ConfirmedAsset = { kind: UploadKind; name: string; mimeType: string; size: number; storageKey: string; uri: string };
export type UploadProgress = (ratio: number) => void;

function inferCoverType(uri: string) {
  if (uri.startsWith('data:')) return uri.slice(5).split(';')[0] || 'image/jpeg';
  if (/\.png(?:\?|$)/i.test(uri)) return 'image/png';
  if (/\.webp(?:\?|$)/i.test(uri)) return 'image/webp';
  return 'image/jpeg';
}

function inferVideoType(name: string, mimeType?: string | null) {
  if (mimeType && ['video/mp4', 'video/webm', 'video/quicktime'].includes(mimeType)) return mimeType;
  if (/\.webm$/i.test(name)) return 'video/webm';
  if (/\.mov$/i.test(name)) return 'video/quicktime';
  return 'video/mp4';
}

async function upload(uri: string, name: string, contentType: string, kind: UploadKind, onProgress?: UploadProgress) {
  const size = await localFileSize(uri);
  if (!size) throw new Error('Le fichier sélectionné est vide ou illisible.');
  const presign = await apiRequest<{ uploadId: string; uploadUrl: string; headers: Record<string, string> }>('/v1/uploads/presign', { method: 'POST', body: JSON.stringify({ name, contentType, size, kind }) });
  let status: number;
  try {
    status = await putFile(uri, presign.uploadUrl, presign.headers, onProgress);
  } catch {
    throw new Error('L’envoi a été interrompu. Vérifie ta connexion puis réessaie.');
  }
  if (status < 200 || status >= 300) throw new Error(`Le stockage a refusé le fichier (${status}).`);
  return (await apiRequest<{ asset: ConfirmedAsset }>('/v1/uploads/confirm', { method: 'POST', body: JSON.stringify({ uploadId: presign.uploadId }) })).asset;
}

export async function uploadCover(uri: string) {
  return upload(uri, `cover-${Date.now()}.${inferCoverType(uri).split('/')[1] ?? 'jpg'}`, inferCoverType(uri), 'cover');
}

export async function uploadProductFile(attachment: ProductAttachment, onProgress?: UploadProgress) {
  return upload(attachment.uri, attachment.name, attachment.mimeType ?? 'application/octet-stream', 'product_file', onProgress);
}

export async function uploadLessonVideo(video: { uri: string; name: string; mimeType?: string | null }, onProgress?: UploadProgress) {
  return upload(video.uri, video.name, inferVideoType(video.name, video.mimeType), 'lesson_video', onProgress);
}
