import { togglePostReaction } from '@/server/community-channels-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

/** Ajoute ou retire ma réaction : `{ emoji }`. */
export async function POST(request: Request, { id, postId }: { id: string; postId: string }) {
  try {
    const user = await requireUser(request);
    const body = await request.json().catch(() => null);
    return json(request, { reactions: await togglePostReaction(id, postId, user.id, body) });
  } catch (error) { return errorResponse(request, error); }
}
