import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';
import { createUpload, type UploadKind } from '@/server/storage-service';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json() as { name?: string; contentType?: string; size?: number; kind?: UploadKind };
    // Tout compte peut envoyer une image (photo de profil) ; les fichiers et vidéos sont réservés aux créateurs.
    if (user.role !== 'creator' && body.kind !== 'cover') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
    return json(request, await createUpload(user.id, body), 201);
  } catch (error) { return errorResponse(request, error); }
}
