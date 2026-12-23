import type { PublicUserRole } from '@/providers/session-provider';
import { registerUser } from '@/server/auth-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const body = await request.json() as { name?: string; email?: string; password?: string; role?: PublicUserRole };
    if (!body.name || body.name.trim().length < 2 || body.name.trim().length > 100) throw new ApiError(400, 'INVALID_NAME', 'Le nom doit contenir entre 2 et 100 caractères.');
    if (!body.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) throw new ApiError(400, 'INVALID_EMAIL', 'Adresse email invalide.');
    if (!body.password || body.password.length < 8 || body.password.length > 128) throw new ApiError(400, 'INVALID_PASSWORD', 'Le mot de passe doit contenir entre 8 et 128 caractères.');
    if (body.role !== 'client' && body.role !== 'creator') throw new ApiError(400, 'INVALID_ROLE', 'Rôle invalide.');
    return json(request, await registerUser({ name: body.name, email: body.email, password: body.password, role: body.role }, request.headers.get('user-agent') ?? undefined), 201);
  } catch (error) { return errorResponse(request, error); }
}
