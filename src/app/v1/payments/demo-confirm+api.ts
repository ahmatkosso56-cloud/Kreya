import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';
import { assertDemoAllowed } from '@/server/payment-providers';
import { paymentStore } from '@/server/payment-store';

export function OPTIONS(request: Request) { return options(request); }

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    assertDemoAllowed();
    const body = await request.json().catch(() => null) as { reference?: unknown } | null;
    const reference = typeof body?.reference === 'string' ? body.reference.trim() : '';
    if (!reference) throw new ApiError(400, 'REFERENCE_REQUIRED', 'Référence de paiement requise.');

    const current = await paymentStore.findByReference(reference);
    if (!current) throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Paiement introuvable.');
    if (current.buyerId !== user.id) throw new ApiError(403, 'FORBIDDEN', 'Accès refusé.');
    if (current.method.provider !== 'demo') throw new ApiError(400, 'DEMO_PAYMENT_REQUIRED', 'Confirmation réservée aux paiements démo.');
    if (current.status === 'failed' || current.status === 'cancelled' || current.status === 'expired' || current.status === 'refunded') {
      throw new ApiError(409, 'PAYMENT_NOT_CONFIRMABLE', 'Ce paiement ne peut plus être confirmé.');
    }

    const payment = current.status === 'succeeded'
      ? current
      : await paymentStore.updateStatus(reference, 'succeeded', { paymentProviderFee: 0 });
    if (!payment) throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Paiement introuvable.');

    return json(request, {
      providerReference: reference,
      status: payment.status,
      paidAt: payment.paidAt,
      itemType: payment.itemType,
      itemId: payment.itemId,
    });
  } catch (error) {
    return errorResponse(request, error);
  }
}
