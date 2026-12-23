import { requireAdmin } from '@/server/admin-auth';
import { updateAdminUserStatus } from '@/server/admin-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function PATCH(request: Request, { id }: { id: string }) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json() as { action?: 'suspend' | 'reactivate' };
    if (!body.action) throw new ApiError(400, 'ACTION_REQUIRED', 'Action requise.');
    return json(request, { user: await updateAdminUserStatus({ userId: id, action: body.action, actor: admin }) });
  } catch (error) {
    return errorResponse(request, error);
  }
}
