import { revokeSession } from '@/server/auth-service';
import { errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const body = await request.json() as { refreshToken?: string; pushToken?: string };
    if (body.refreshToken) await revokeSession(body.refreshToken, body.pushToken);
    return json(request, { success: true });
  } catch (error) { return errorResponse(request, error); }
}
