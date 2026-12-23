import { requestPasswordReset } from '@/server/auth-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const body = await request.json() as { email?: string };
    if (!body.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) throw new ApiError(400, 'INVALID_EMAIL', 'Adresse email invalide.');
    return json(request, await requestPasswordReset(body.email));
  } catch (error) { return errorResponse(request, error); }
}
