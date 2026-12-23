import { blockUser, listBlockedUsers } from '@/server/safety-service';
import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try { return json(request, { users: await listBlockedUsers((await requireUser(request)).id) }); }
  catch (error) { return errorResponse(request, error); }
}
export async function POST(request: Request) {
  try {
    const user = await requireUser(request); const body = await request.json() as { userId?: string; blocked?: boolean };
    if (!body.userId || typeof body.blocked !== 'boolean') throw new ApiError(400, 'INVALID_BLOCK_ACTION', 'Action invalide.');
    await blockUser(user.id, body.userId, body.blocked); return json(request, { success: true });
  } catch (error) { return errorResponse(request, error); }
}
