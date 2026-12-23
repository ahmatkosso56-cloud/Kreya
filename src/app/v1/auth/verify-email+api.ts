import { verifyEmailByToken } from '@/server/auth-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const body = await request.json() as { token?: unknown };
    if (typeof body.token !== 'string' || !body.token.trim()) throw new ApiError(400, 'TOKEN_REQUIRED', 'Code requis.');
    await verifyEmailByToken(body.token.trim());
    return json(request, { success: true });
  } catch (error) { return errorResponse(request, error); }
}
