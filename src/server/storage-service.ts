import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import { database } from '@/server/database';
import { ApiError } from '@/server/http';

export type UploadKind = 'cover' | 'product_file' | 'lesson_video';
const limits: Record<UploadKind, number> = { cover: 10 * 1024 * 1024, product_file: 100 * 1024 * 1024, lesson_video: 500 * 1024 * 1024 };
// Un gros fichier sur un réseau mobile lent a besoin de temps avant que l’URL signée n’expire.
const MAX_UPLOADS_PER_HOUR = 60;
const uploadMinutes: Record<UploadKind, number> = { cover: 10, product_file: 60, lesson_video: 180 };
const allowedTypes: Record<UploadKind, string[]> = {
  cover: ['image/jpeg', 'image/png', 'image/webp'],
  product_file: ['application/pdf', 'application/zip', 'application/x-zip-compressed'],
  lesson_video: ['video/mp4', 'video/webm', 'video/quicktime'],
};

function config() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) throw new ApiError(503, 'STORAGE_NOT_CONFIGURED', 'Stockage Cloudflare R2 non configuré.');
  return { accountId, bucket, publicBaseUrl: process.env.R2_PUBLIC_BASE_URL?.replace(/\/$/, ''), client: new S3Client({ region: 'auto', endpoint: `https://${accountId}.r2.cloudflarestorage.com`, credentials: { accessKeyId, secretAccessKey } }) };
}

function cleanExtension(name: string) {
  const extension = name.toLowerCase().match(/\.[a-z0-9]{1,8}$/)?.[0] ?? '';
  return extension;
}

export async function createUpload(userId: string, input: { name?: string; contentType?: string; size?: number; kind?: UploadKind }) {
  if (!input.name || input.name.length > 255 || !input.contentType || !input.kind || !Number.isInteger(input.size)) throw new ApiError(400, 'INVALID_UPLOAD', 'Informations du fichier invalides.');
  if (!allowedTypes[input.kind]?.includes(input.contentType)) throw new ApiError(400, 'UNSUPPORTED_FILE_TYPE', 'Ce type de fichier n’est pas accepté.');
  if (!input.size || input.size <= 0 || input.size > limits[input.kind]) throw new ApiError(400, 'FILE_TOO_LARGE', `Le fichier dépasse la limite de ${Math.round(limits[input.kind] / 1024 / 1024)} Mo.`);
  const { bucket, client, publicBaseUrl } = config();
  const recent = await database()`SELECT count(*)::int AS count FROM uploads WHERE user_id = ${userId} AND created_at > now() - interval '1 hour'` as { count: number }[];
  if (recent[0].count >= MAX_UPLOADS_PER_HOUR) throw new ApiError(429, 'TOO_MANY_UPLOADS', 'Trop d’envois récents. Réessaie dans une heure.');
  const objectKey = `users/${userId}/${input.kind}/${crypto.randomUUID()}${cleanExtension(input.name)}`;
  const minutes = uploadMinutes[input.kind];
  const expiresIn = minutes * 60;
  const uploadUrl = await getSignedUrl(client, new PutObjectCommand({ Bucket: bucket, Key: objectKey, ContentType: input.contentType, ContentLength: input.size }), { expiresIn });
  const rows = await database()`INSERT INTO uploads (user_id, object_key, original_name, content_type, size, kind, expires_at) VALUES (${userId}, ${objectKey}, ${input.name}, ${input.contentType}, ${input.size}, ${input.kind}, now() + make_interval(mins => ${minutes}::int)) RETURNING id, expires_at` as { id: string; expires_at: string | Date }[];
  return { uploadId: rows[0].id, uploadUrl, objectKey, publicUrl: input.kind === 'cover' && publicBaseUrl ? `${publicBaseUrl}/${objectKey}` : undefined, expiresAt: new Date(rows[0].expires_at).toISOString(), headers: { 'Content-Type': input.contentType } };
}

/** Lien de lecture temporaire d’une vidéo privée (assez long pour regarder la leçon en entier). */
export async function createStreamUrl(objectKey: string) {
  const { bucket, client } = config();
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: objectKey }), { expiresIn: 4 * 60 * 60 });
}

function safeDownloadName(name?: string | null) {
  const cleaned = (name ?? 'kreya-fichier')
    .replace(/[\r\n"]/g, '')
    .replace(/[\\/:*?<>|]+/g, '-')
    .trim();
  return cleaned || 'kreya-fichier';
}

export async function createDownloadUrl(input: { objectKey: string; fileName?: string | null; expiresIn?: number }) {
  const { bucket, client } = config();
  const expiresIn = Math.min(Math.max(input.expiresIn ?? 5 * 60, 60), 15 * 60);
  const fileName = safeDownloadName(input.fileName);
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: input.objectKey,
    ResponseContentDisposition: `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
  });
  const url = await getSignedUrl(client, command, { expiresIn });
  return { url, expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(), expiresIn };
}

export async function confirmUpload(userId: string, uploadId: string) {
  const rows = await database()`SELECT id, object_key, original_name, content_type, size, kind, expires_at FROM uploads WHERE id = ${uploadId} AND user_id = ${userId} AND status = 'pending' LIMIT 1` as { id: string; object_key: string; original_name: string; content_type: string; size: string | number; kind: UploadKind; expires_at: string | Date }[];
  const upload = rows[0];
  if (!upload || new Date(upload.expires_at).getTime() < Date.now()) throw new ApiError(404, 'UPLOAD_NOT_FOUND', 'Envoi expiré ou introuvable.');
  const { bucket, client, publicBaseUrl } = config();
  let metadata;
  try { metadata = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: upload.object_key })); }
  catch { throw new ApiError(409, 'UPLOAD_INCOMPLETE', 'Le fichier n’a pas encore été reçu par R2.'); }
  if (metadata.ContentLength !== Number(upload.size) || metadata.ContentType !== upload.content_type) throw new ApiError(409, 'UPLOAD_MISMATCH', 'Le fichier reçu ne correspond pas à la demande.');
  await database()`UPDATE uploads SET status = 'uploaded', uploaded_at = now() WHERE id = ${upload.id}`;
  return {
    kind: upload.kind,
    name: upload.original_name,
    mimeType: upload.content_type,
    size: Number(upload.size),
    storageKey: upload.object_key,
    uri: upload.kind === 'cover' && publicBaseUrl ? `${publicBaseUrl}/${upload.object_key}` : `r2://${upload.object_key}`,
  };
}
