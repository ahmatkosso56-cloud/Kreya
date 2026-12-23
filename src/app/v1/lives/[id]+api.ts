import { errorResponse, json, optionalUser, options } from '@/server/http';
import { getLive } from '@/server/live-service';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request, { id }: { id: string }) {
  try {
    const user = await optionalUser(request);
    return json(request, { live: await getLive(id, user?.id ?? null) });
  } catch (error) { return errorResponse(request, error); }
}
