import { errorResponse, json, options, requireUser } from '@/server/http';
import { createLive, listCreatorLives } from '@/server/live-service';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    return json(request, { lives: await listCreatorLives(user.id, user.role) });
  } catch (error) { return errorResponse(request, error); }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json().catch(() => null);
    return json(request, { live: await createLive(user.id, user.role, body) }, 201);
  } catch (error) { return errorResponse(request, error); }
}
