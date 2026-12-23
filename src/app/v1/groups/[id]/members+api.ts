import { listMembers } from '@/server/community-channels-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request, { id }: { id: string }) {
  try { return json(request, { members: await listMembers(id, (await requireUser(request)).id) }); }
  catch (error) { return errorResponse(request, error); }
}
