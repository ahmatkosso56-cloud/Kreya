import { listCreatorCustomers } from '@/server/creator-insights-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    return json(request, { customers: await listCreatorCustomers(user.id, user.role) });
  } catch (error) { return errorResponse(request, error); }
}
