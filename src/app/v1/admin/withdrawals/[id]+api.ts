import { requireAdmin } from '@/server/admin-auth';
import { revealWithdrawalDestination, updateWithdrawalStatus } from '@/server/admin-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request, { id }: { id: string }) {
  try {
    const actor = await requireAdmin(request);
    return json(request, { destination: await revealWithdrawalDestination(id, actor) });
  } catch (error) {
    return errorResponse(request, error);
  }
}

export async function PATCH(request: Request, { id }: { id: string }) {
  try {
    const actor = await requireAdmin(request);
    const body = await request.json() as { action?: 'approve' | 'reject' | 'mark_paid'; adminNote?: string; rejectionReason?: string };
    if (!body.action) throw new ApiError(400, 'ACTION_REQUIRED', 'Action requise.');
    return json(request, { withdrawal: await updateWithdrawalStatus({ withdrawalId: id, action: body.action, adminNote: body.adminNote, rejectionReason: body.rejectionReason, actor }) });
  } catch (error) {
    return errorResponse(request, error);
  }
}
