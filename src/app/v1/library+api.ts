import { errorResponse, json, options, requireUser } from '@/server/http';
import { getLibrary } from '@/server/library-service';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    return json(request, await getLibrary(user.id));
  } catch (error) {
    return errorResponse(request, error);
  }
}
