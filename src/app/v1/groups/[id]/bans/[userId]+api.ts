import { unban } from '@/server/community-channels-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

/** Lève le bannissement. */
export async function DELETE(request: Request, { id, userId }: { id: string; userId: string }) {
  try { await unban(id, (await requireUser(request)).id, userId); return json(request, { success: true }); }
  catch (error) { return errorResponse(request, error); }
}
