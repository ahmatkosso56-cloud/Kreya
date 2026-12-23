import { loginUser } from '@/server/auth-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const body = await request.json() as { email?: string; password?: string };
    if (!body.email || !body.password) throw new ApiError(400, 'MISSING_CREDENTIALS', 'Email et mot de passe requis.');
    return json(request, await loginUser(body.email, body.password, request.headers.get('user-agent') ?? undefined));
  } catch (error) { return errorResponse(request, error); }
}
