import { archiveGroup, getGroup } from '@/server/community-service';
import { errorResponse, json, noContent, optionalUser, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

/** Une communauté avec ses derniers messages ; ouvert aux visiteurs pour les groupes publics. */
export async function GET(request: Request, { id }: { id: string }) {
  try { return json(request, { group: await getGroup(id, (await optionalUser(request))?.id ?? null) }); }
  catch (error) { return errorResponse(request, error); }
}
export async function DELETE(request: Request, { id }: { id: string }) {
  try { await archiveGroup(id, (await requireUser(request)).id); return noContent(request); }
  catch (error) { return errorResponse(request, error); }
}
