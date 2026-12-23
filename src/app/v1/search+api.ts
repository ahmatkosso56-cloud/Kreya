import { errorResponse, json, optionalUser, options } from '@/server/http';
import { searchEverything } from '@/server/search-service';

export function OPTIONS(request: Request) { return options(request); }

/** `?q=` : créateurs, communautés publiques et lives publics. Ouvert sans compte. */
export async function GET(request: Request) {
  try {
    const user = await optionalUser(request);
    return json(request, await searchEverything(new URL(request.url).searchParams.get('q') ?? '', user?.id ?? null));
  } catch (error) { return errorResponse(request, error); }
}
