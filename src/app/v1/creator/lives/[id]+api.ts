import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';
import { cancelLive, getCreatorLive, setLiveReplay, updateLive } from '@/server/live-service';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    if (user.role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
    return json(request, { live: await getCreatorLive(user.id, id) });
  } catch (error) { return errorResponse(request, error); }
}

export async function PUT(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    const body = await request.json().catch(() => null);
    return json(request, { live: await updateLive(user.id, user.role, id, body) });
  } catch (error) { return errorResponse(request, error); }
}

/** `{ action: 'cancel' }` ou `{ action: 'replay', replayUrl }`. */
export async function PATCH(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    const body = await request.json().catch(() => null) as { action?: string } | null;
    if (body?.action === 'cancel') return json(request, await cancelLive(user.id, user.role, id));
    if (body?.action === 'replay') return json(request, { live: await setLiveReplay(user.id, user.role, id, body) });
    throw new ApiError(400, 'INVALID_ACTION', 'Action inconnue.');
  } catch (error) { return errorResponse(request, error); }
}
