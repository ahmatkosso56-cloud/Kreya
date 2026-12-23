import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';
import { createWithdrawal } from '@/server/wallet-service';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const identity = await requireUser(request);
    const body = await request.json() as { amount?: number; currency?: string; method?: string; destination?: string };
    if (!body.amount || !body.method || !body.destination) throw new ApiError(400, 'MISSING_FIELD', 'Tous les champs du retrait sont requis.');
    return json(request, await createWithdrawal(identity.id, { amount: body.amount, currency: body.currency, method: body.method, destination: body.destination }), 201);
  } catch (error) { return errorResponse(request, error); }
}
