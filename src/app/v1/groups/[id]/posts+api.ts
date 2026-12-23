import { addPost, listOlderPosts } from '@/server/community-service';
import { ApiError, errorResponse, json, optionalUser, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

/** `?before=<date>` : la page suivante de messages plus anciens. */
export async function GET(request: Request, { id }: { id: string }) {
  try {
    const before = new URL(request.url).searchParams.get('before');
    if (!before) throw new ApiError(400, 'CURSOR_REQUIRED', 'Indique la date du plus ancien message affiché.');
    return json(request, await listOlderPosts(id, (await optionalUser(request))?.id ?? null, before));
  } catch (error) { return errorResponse(request, error); }
}
export async function POST(request: Request, { id }: { id: string }) {
  try { const user = await requireUser(request); return json(request, { post: await addPost(id, user.id, await request.json()) }, 201); }
  catch (error) { return errorResponse(request, error); }
}
