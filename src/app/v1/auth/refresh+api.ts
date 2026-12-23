import { refreshSession } from '@/server/auth-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const body = await request.json() as { refreshToken?: string };
    if (!body.refreshToken) throw new ApiError(400, 'MISSING_REFRESH_TOKEN', 'Jeton de renouvellement requis.');
    return json(request, await refreshSession(body.refreshToken));
  } catch (error) { return errorResponse(request, error); }
}
