import { registerPushToken } from '@/server/notification-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json() as { token?: string; platform?: string };
    await registerPushToken(user.id, body.token ?? '', body.platform ?? '');
    return json(request, { success: true });
  } catch (error) { return errorResponse(request, error); }
}
