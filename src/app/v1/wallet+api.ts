import { errorResponse, json, options, requireUser } from '@/server/http';
import { getWallet } from '@/server/wallet-service';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try { return json(request, await getWallet((await requireUser(request)).id)); }
  catch (error) { return errorResponse(request, error); }
}
