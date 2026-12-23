import { errorResponse, json, optionalUser, options } from '@/server/http';
import { listLives } from '@/server/live-service';

export function OPTIONS(request: Request) { return options(request); }

/** Public : agenda des lives. `?scope=registered` : mes inscriptions (connexion requise). */
export async function GET(request: Request) {
  try {
    const user = await optionalUser(request);
    const scope = new URL(request.url).searchParams.get('scope') === 'registered' ? 'registered' : 'upcoming';
    return json(request, { lives: await listLives(user?.id ?? null, scope) });
  } catch (error) { return errorResponse(request, error); }
}
