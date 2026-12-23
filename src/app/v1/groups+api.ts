import { createGroup, listGroups } from '@/server/community-service';
import { errorResponse, json, optionalUser, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  // Ouvert sans compte : les visiteurs découvrent les communautés avant de s’inscrire.
  try { const user = await optionalUser(request); return json(request, { groups: await listGroups(user?.id ?? null) }); }
  catch (error) { return errorResponse(request, error); }
}
export async function POST(request: Request) {
  try { const user = await requireUser(request); return json(request, { group: await createGroup(user.id, await request.json()) }, 201); }
  catch (error) { return errorResponse(request, error); }
}
