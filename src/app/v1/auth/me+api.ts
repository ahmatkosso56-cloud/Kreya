import { getUser, updateUserProfile } from '@/server/auth-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try {
    const identity = await requireUser(request);
    return json(request, { user: await getUser(identity.id) });
  } catch (error) { return errorResponse(request, error); }
}
export async function PUT(request: Request) {
  try {
    const identity = await requireUser(request);
    return json(request, { user: await updateUserProfile(identity.id, await request.json()) });
  } catch (error) { return errorResponse(request, error); }
}
