import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';
import { confirmUpload } from '@/server/storage-service';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json() as { uploadId?: string };
    if (!body.uploadId) throw new ApiError(400, 'MISSING_UPLOAD_ID', 'Identifiant d’envoi requis.');
    return json(request, { asset: await confirmUpload(user.id, body.uploadId) });
  } catch (error) { return errorResponse(request, error); }
}
