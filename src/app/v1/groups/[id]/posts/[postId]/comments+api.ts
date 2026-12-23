import { addComment } from '@/server/community-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request, { id, postId }: { id: string; postId: string }) {
  try { const user = await requireUser(request); return json(request, { comment: await addComment(id, postId, user.id, await request.json()) }, 201); }
  catch (error) { return errorResponse(request, error); }
}
