import { getCreatorProfile, updateCreatorProfile } from '@/server/creator-shop-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try { return json(request, { profile: await getCreatorProfile((await requireUser(request)).id) }); }
  catch (error) { return errorResponse(request, error); }
}
export async function PUT(request: Request) {
  try { return json(request, { profile: await updateCreatorProfile((await requireUser(request)).id, await request.json()) }); }
  catch (error) { return errorResponse(request, error); }
}
