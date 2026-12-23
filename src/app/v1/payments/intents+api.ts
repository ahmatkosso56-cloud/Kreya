import { createServerPayment, parsePaymentIntent } from '@/server/payment-service';
import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const idempotencyKey = request.headers.get('X-Idempotency-Key');
    if (!idempotencyKey || idempotencyKey.length < 12 || idempotencyKey.length > 128) throw new ApiError(400, 'INVALID_IDEMPOTENCY_KEY', 'Clé d’idempotence requise.');
    const input = parsePaymentIntent(await request.json());
    return json(request, await createServerPayment({ ...input, buyerId: user.id }, idempotencyKey), 201);
  } catch (error) {
    return errorResponse(request, error);
  }
}
