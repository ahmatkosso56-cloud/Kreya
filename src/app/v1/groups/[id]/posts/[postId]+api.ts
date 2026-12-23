import { deletePost, editPost, setPostPinned } from '@/server/community-service';
import { ApiError, errorResponse, json, noContent, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function DELETE(request: Request, { id, postId }: { id: string; postId: string }) {
  try { await deletePost(id, postId, (await requireUser(request)).id); return noContent(request); }
  catch (error) { return errorResponse(request, error); }
}

/** `{ pinned }` : épingle ou détache la publication. `{ content }` : l’auteur modifie son message. */
export async function PATCH(request: Request, { id, postId }: { id: string; postId: string }) {
  try {
    const user = await requireUser(request);
    const body = await request.json().catch(() => null) as { pinned?: unknown; content?: unknown } | null;
    if (body && 'content' in body) return json(request, { post: await editPost(id, postId, user.id, body) });
    if (typeof body?.pinned !== 'boolean') throw new ApiError(400, 'INVALID_PIN', 'Indique si la publication est épinglée.');
    await setPostPinned(id, postId, user.id, body.pinned);
    return json(request, { success: true });
  } catch (error) { return errorResponse(request, error); }
}
