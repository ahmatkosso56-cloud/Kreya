import { ApiError, errorResponse, json, options } from '@/server/http';
import { getProviderAdapter, parseProviderNotification } from '@/server/payment-providers';
import { applyProviderState } from '@/server/payment-service';
import { paymentStore } from '@/server/payment-store';

export function OPTIONS(request: Request) { return options(request); }

// Certains prestataires testent l’URL de notification avec un simple GET.
export function GET(request: Request) { return json(request, { ok: true }); }

export async function POST(request: Request, { provider }: { provider: string }) {
  try {
    const notification = await parseProviderNotification(provider, request);
    const payment = await paymentStore.findByReference(notification.reference);
    if (!payment) throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Paiement introuvable.');
    if (payment.method.provider !== notification.provider) throw new ApiError(403, 'PROVIDER_MISMATCH', 'Ce paiement appartient à un autre prestataire.');

    const state = notification.signedState ?? await getProviderAdapter(notification.provider).verifyPayment?.(payment);
    if (!state) throw new ApiError(501, 'PROVIDER_ADAPTER_REQUIRED', 'Vérification impossible pour ce prestataire.');
    await applyProviderState(payment, state);

    const recorded = await paymentStore.recordWebhook(notification.provider, notification.eventKey, notification.reference, state.status);
    return json(request, { received: true, duplicate: !recorded });
  } catch (error) {
    return errorResponse(request, error);
  }
}
