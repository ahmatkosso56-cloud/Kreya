import { deletePost } from '@/server/community-service';
import { errorResponse, noContent, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function DELETE(request: Request, { id, postId }: { id: string; postId: string }) {
  try { await deletePost(id, postId, (await requireUser(request)).id); return noContent(request); }
  catch (error) { return errorResponse(request, error); }
}
