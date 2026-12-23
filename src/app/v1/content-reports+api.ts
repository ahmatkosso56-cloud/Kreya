import { reportContent } from '@/server/safety-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try { return json(request, await reportContent((await requireUser(request)).id, await request.json()), 201); }
  catch (error) { return errorResponse(request, error); }
}
