import { getPreferences, updatePreferences } from '@/server/notification-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try { return json(request, { preferences: await getPreferences((await requireUser(request)).id) }); }
  catch (error) { return errorResponse(request, error); }
}
export async function PUT(request: Request) {
  try {
    const user = await requireUser(request);
    return json(request, { preferences: await updatePreferences(user.id, await request.json()) });
  } catch (error) { return errorResponse(request, error); }
}
