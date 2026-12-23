import { requireAdmin } from '@/server/admin-auth';
import { refundAdminPayment } from '@/server/admin-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function PATCH(request: Request, { id }: { id: string }) {
  try {
    const actor = await requireAdmin(request);
    const body = await request.json() as { action?: 'refund'; reason?: string };
    if (body.action !== 'refund') throw new ApiError(400, 'ACTION_REQUIRED', 'Action requise.');
    return json(request, { payment: await refundAdminPayment({ paymentId: id, reason: body.reason, actor }) });
  } catch (error) {
    return errorResponse(request, error);
  }
}
