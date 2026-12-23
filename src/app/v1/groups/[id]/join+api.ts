import { joinGroup, leaveGroup } from '@/server/community-service';
import { errorResponse, json, noContent, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request, { id }: { id: string }) {
  try { return json(request, { status: await joinGroup(id, (await requireUser(request)).id) }); }
  catch (error) { return errorResponse(request, error); }
}
export async function DELETE(request: Request, { id }: { id: string }) {
  try { await leaveGroup(id, (await requireUser(request)).id); return noContent(request); }
  catch (error) { return errorResponse(request, error); }
}
