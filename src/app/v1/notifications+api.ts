import { createNotification, listNotifications } from '@/server/notification-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try { return json(request, { notifications: await listNotifications((await requireUser(request)).id) }); }
  catch (error) { return errorResponse(request, error); }
}
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    return json(request, { notification: await createNotification(user.id, await request.json()) }, 201);
  } catch (error) { return errorResponse(request, error); }
}
