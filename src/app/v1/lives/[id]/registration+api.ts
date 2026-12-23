import { errorResponse, json, options, requireUser } from '@/server/http';
import { registerForLive, unregisterFromLive } from '@/server/live-service';

export function OPTIONS(request: Request) { return options(request); }

/** Inscription gratuite au live. */
export async function POST(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    return json(request, { live: await registerForLive(user.id, id) });
  } catch (error) { return errorResponse(request, error); }
}

export async function DELETE(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    return json(request, { live: await unregisterFromLive(user.id, id) });
  } catch (error) { return errorResponse(request, error); }
}
