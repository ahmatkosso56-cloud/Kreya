import { activateCreatorAccount } from '@/server/auth-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try { return json(request, { user: await activateCreatorAccount((await requireUser(request)).id) }); }
  catch (error) { return errorResponse(request, error); }
}
