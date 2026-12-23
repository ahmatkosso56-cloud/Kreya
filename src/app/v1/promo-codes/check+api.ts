import { errorResponse, json, options, requireUser } from '@/server/http';
import { quotePromoCode } from '@/server/payment-service';

export function OPTIONS(request: Request) { return options(request); }

/** Prix réduit d’un contenu, affiché avant le paiement. Le prix réel est recalculé au paiement. */
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json() as { itemType?: unknown; itemId?: unknown; code?: unknown };
    return json(request, await quotePromoCode({ itemType: body.itemType, itemId: body.itemId, code: body.code, buyerId: user.id }));
  } catch (error) { return errorResponse(request, error); }
}
