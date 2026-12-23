import { togglePostLike } from '@/server/community-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request, { id, postId }: { id: string; postId: string }) {
  try { return json(request, { liked: await togglePostLike(id, postId, (await requireUser(request)).id) }); }
  catch (error) { return errorResponse(request, error); }
}
