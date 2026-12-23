import { reviewJoinRequest } from '@/server/community-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request, { id }: { id: string }) {
  try { await reviewJoinRequest(id, (await requireUser(request)).id, await request.json()); return json(request, { success: true }); }
  catch (error) { return errorResponse(request, error); }
}
