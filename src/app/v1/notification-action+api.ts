import { notificationAction } from '@/server/notification-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json() as { action: 'read' | 'read_all' | 'delete'; id?: string };
    await notificationAction(user.id, body.action, body.id);
    return json(request, { success: true });
  } catch (error) { return errorResponse(request, error); }
}
