import { requireAdmin } from '@/server/admin-auth';
import { updateAdminReportStatus } from '@/server/admin-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function PATCH(request: Request, { id }: { id: string }) {
  try {
    const actor = await requireAdmin(request);
    const body = await request.json() as { action?: 'review' | 'dismiss' | 'action' };
    if (!body.action) throw new ApiError(400, 'ACTION_REQUIRED', 'Action requise.');
    return json(request, { report: await updateAdminReportStatus({ reportId: id, action: body.action, actor }) });
  } catch (error) {
    return errorResponse(request, error);
  }
}
