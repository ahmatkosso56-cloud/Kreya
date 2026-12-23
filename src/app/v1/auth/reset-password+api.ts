import { resetPassword } from '@/server/auth-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const body = await request.json() as { token?: string; password?: string };
    if (!body.token) throw new ApiError(400, 'TOKEN_REQUIRED', 'Jeton requis.');
    if (!body.password) throw new ApiError(400, 'PASSWORD_REQUIRED', 'Mot de passe requis.');
    await resetPassword(body.token, body.password);
    return json(request, { success: true });
  } catch (error) { return errorResponse(request, error); }
}
