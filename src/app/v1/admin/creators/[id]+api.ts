import { requireAdmin } from '@/server/admin-auth';
import { getAdminCreatorDetail, updateCreatorAdminStatus } from '@/server/admin-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request, { id }: { id: string }) {
  try {
    await requireAdmin(request);
    return json(request, { detail: await getAdminCreatorDetail(id) });
  } catch (error) {
    return errorResponse(request, error);
  }
}

export async function PATCH(request: Request, { id }: { id: string }) {
  try {
    const actor = await requireAdmin(request);
    const body = await request.json() as { action?: 'verify' | 'unverify' | 'suspend' | 'reactivate' };
    if (!body.action) throw new ApiError(400, 'ACTION_REQUIRED', 'Action requise.');
    return json(request, { creator: await updateCreatorAdminStatus({ creatorId: id, action: body.action, actor }) });
  } catch (error) {
    return errorResponse(request, error);
  }
}
