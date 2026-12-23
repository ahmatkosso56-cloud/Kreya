import { getCreatorAnalytics } from '@/server/analytics-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try { const user = await requireUser(request); return json(request, await getCreatorAnalytics(user.id, user.role)); }
  catch (error) { return errorResponse(request, error); }
}
