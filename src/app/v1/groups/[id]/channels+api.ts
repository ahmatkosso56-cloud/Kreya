import { createChannel } from '@/server/community-channels-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

/** Crée un salon : `{ name, emoji?, staffOnly? }`. */
export async function POST(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    const body = await request.json().catch(() => null);
    return json(request, { channel: await createChannel(id, user.id, body) }, 201);
  } catch (error) { return errorResponse(request, error); }
}
