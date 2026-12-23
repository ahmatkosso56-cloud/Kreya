import { errorResponse, json, options, requireUser } from '@/server/http';
import { listCommunityLives } from '@/server/live-service';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    return json(request, { lives: await listCommunityLives(user.id, id) });
  } catch (error) { return errorResponse(request, error); }
}
