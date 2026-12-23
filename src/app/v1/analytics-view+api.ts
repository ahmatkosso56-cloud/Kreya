import { trackContentView } from '@/server/analytics-service';
import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const user = await requireUser(request); const body = await request.json() as { type?: string; itemId?: string };
    if (!body.type || !body.itemId) throw new ApiError(400, 'CONTENT_REQUIRED', 'Contenu requis.');
    await trackContentView(user.id, body.type, body.itemId); return json(request, { success: true });
  } catch (error) { return errorResponse(request, error); }
}
