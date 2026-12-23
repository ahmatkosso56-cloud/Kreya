import type { BuyerPayment, PaymentIntentInput, PaymentIntentResult, PaymentStatus } from '@/types/payment';
import { apiEnabled, apiRequest } from '@/utils/api-client';

export const paymentsEnabled = apiEnabled;

type StatusResult = { status: PaymentStatus; paidAt?: string; payment?: BuyerPayment };

/** `attemptKey` reste la même si l’acheteur relance après une coupure réseau : un seul paiement est créé. */
export async function createPaymentIntent(input: PaymentIntentInput, attemptKey: string): Promise<PaymentIntentResult> {
  if (!apiEnabled) return { providerReference: `demo-${Date.now()}`, status: 'succeeded', demo: true };
  return apiRequest<PaymentIntentResult>('/v1/payments/intents', { method: 'POST', headers: { 'X-Idempotency-Key': attemptKey }, body: JSON.stringify(input) });
}

export function createAttemptKey() {
  return `kreya-${Date.now()}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

export async function confirmDemoPayment(reference: string) {
  if (!apiEnabled) return { status: 'succeeded' as const, paidAt: new Date().toISOString() };
  return apiRequest<StatusResult>('/v1/payments/demo-confirm', { method: 'POST', body: JSON.stringify({ reference }) });
}

export async function getPaymentStatus(reference: string) {
  return apiRequest<StatusResult>(`/v1/payments/status/${encodeURIComponent(reference)}`);
}

export async function listMyPayments() {
  return (await apiRequest<{ payments: BuyerPayment[] }>('/v1/payments')).payments;
}
