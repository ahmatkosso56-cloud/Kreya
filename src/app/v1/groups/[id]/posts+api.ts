import { addPost } from '@/server/community-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request, { id }: { id: string }) {
  try { const user = await requireUser(request); return json(request, { post: await addPost(id, user.id, await request.json()) }, 201); }
  catch (error) { return errorResponse(request, error); }
}
