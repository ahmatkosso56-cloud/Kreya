import { removeMember, setMemberRole } from '@/server/community-channels-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

/** Change le rôle d’un membre : `{ role: 'moderator' | 'member' }`. */
export async function PATCH(request: Request, { id, userId }: { id: string; userId: string }) {
  try {
    const user = await requireUser(request);
    const body = await request.json().catch(() => null);
    await setMemberRole(id, user.id, userId, body);
    return json(request, { success: true });
  } catch (error) { return errorResponse(request, error); }
}

/** Retire un membre de la communauté. */
export async function DELETE(request: Request, { id, userId }: { id: string; userId: string }) {
  try { await removeMember(id, (await requireUser(request)).id, userId); return json(request, { success: true }); }
  catch (error) { return errorResponse(request, error); }
}
