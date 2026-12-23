import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';
import { refreshPendingPayment } from '@/server/payment-service';
import { paymentStore, publicPayment } from '@/server/payment-store';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request, { reference }: { reference: string }) {
  try {
    const user = await requireUser(request);
    const payment = await paymentStore.findByReference(reference);
    if (!payment) throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Paiement introuvable.');
    if (payment.buyerId !== user.id) throw new ApiError(403, 'FORBIDDEN', 'Accès refusé.');
    const current = await refreshPendingPayment(payment);
    return json(request, { providerReference: reference, status: current.status, paidAt: current.paidAt, itemType: current.itemType, itemId: current.itemId, payment: publicPayment(current) });
  } catch (error) {
    return errorResponse(request, error);
  }
}
