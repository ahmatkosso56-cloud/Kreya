import { chargeCurrencyFor, paymentCountries, paymentMethodsFor } from '@/data/payment-countries';
import { ApiError } from '@/server/api-error';
import { database } from '@/server/database';
import { notRestricted } from '@/server/moderation';
import { chargeCurrency, getConfiguredProvider, getProviderAdapter, type ProviderPaymentState } from '@/server/payment-providers';
import { PLATFORM_COMMISSION_RATE, paymentStore, type StoredPayment } from '@/server/payment-store';
import type { PaymentIntentInput, PaymentIntentResult, PurchasableType } from '@/types/payment';

const MAX_AMOUNT = 50_000_000;
const SUPPORTED_CONTENT_TYPES: PurchasableType[] = ['product', 'course', 'live', 'replay', 'community', 'bundle'];

export function parsePaymentIntent(value: unknown): PaymentIntentInput {
  if (!value || typeof value !== 'object') throw new ApiError(400, 'INVALID_BODY', 'Corps de requête invalide.');
  const body = value as Partial<PaymentIntentInput>;
  const itemType = body.itemType ?? 'product';
  const itemId = body.itemId ?? body.productId;
  const itemTitle = body.itemTitle ?? body.productTitle ?? '';

  if (!SUPPORTED_CONTENT_TYPES.includes(itemType)) throw new ApiError(400, 'INVALID_ITEM_TYPE', 'Type de contenu invalide.');
  if (itemType !== 'product' && itemType !== 'course') throw new ApiError(501, 'CONTENT_TYPE_NOT_READY', 'Ce type de contenu sera branché après le moteur transactionnel produit/formation.');
  if (typeof itemId !== 'string' || !itemId.trim()) throw new ApiError(400, 'ITEM_REQUIRED', 'Contenu requis.');
  for (const key of ['countryCode', 'currency', 'customerEmail'] as const) {
    if (typeof body[key] !== 'string' || !body[key]?.trim()) throw new ApiError(400, 'MISSING_FIELD', `Le champ ${key} est requis.`);
  }
  if (!Number.isFinite(body.amount) || !body.amount || body.amount <= 0 || body.amount > MAX_AMOUNT) throw new ApiError(400, 'INVALID_AMOUNT', 'Montant invalide.');
  if (!body.method || typeof body.method.id !== 'string') throw new ApiError(400, 'INVALID_METHOD', 'Méthode de paiement invalide.');

  const country = paymentCountries.find((item) => item.code === body.countryCode);
  const canonicalMethod = country?.methods.find((method) => method.id === body.method?.id);
  if (!country || !canonicalMethod) throw new ApiError(400, 'UNSUPPORTED_METHOD', 'Cette méthode n’est pas disponible dans ce pays.');
  if (canonicalMethod.kind === 'mobile_money' && (!body.customerPhone || body.customerPhone.replace(/\D/g, '').length < 8)) {
    throw new ApiError(400, 'INVALID_PHONE', 'Numéro Mobile Money invalide.');
  }

  return {
    ...body,
    itemType,
    itemId,
    itemTitle,
    productId: itemId,
    productTitle: itemTitle,
    creatorName: body.creatorName ?? '',
    buyerId: body.buyerId ?? '',
    method: canonicalMethod,
  } as PaymentIntentInput;
}

async function loadCanonicalContent(input: PaymentIntentInput) {
  const table = input.itemType === 'product' ? 'products' : 'courses';
  const contents = await database().query(
    `SELECT c.id::text AS id, c.title, c.price, c.currency, c.creator_id, u.name AS creator_name
     FROM ${table} c
     JOIN users u ON u.id = c.creator_id
     WHERE c.id::text = $1 AND c.status = $2 AND u.status = 'active' AND ${notRestricted(input.itemType === 'product' ? 'product' : 'course', 'c.id')}
     LIMIT 1`,
    [input.itemId, 'published'],
  ) as { id: string; title: string; price: string | number; currency: string; creator_id: string; creator_name: string }[];
  const content = contents[0];
  if (!content) throw new ApiError(404, 'CONTENT_NOT_FOUND', 'Contenu indisponible.');
  if (content.creator_id === input.buyerId) throw new ApiError(400, 'OWN_CONTENT', 'Tu ne peux pas acheter ton propre contenu.');
  if (Number(content.price) <= 0) throw new ApiError(400, 'FREE_CONTENT', 'Ce contenu ne nécessite pas de paiement.');

  const access = await database().query(
    `SELECT 1 FROM access_grants WHERE user_id = $1 AND content_type = $2 AND content_id = $3 LIMIT 1`,
    [input.buyerId, input.itemType, content.id],
  );
  if (access.length) throw new ApiError(409, 'ALREADY_OWNED', 'Ce contenu est déjà accessible dans ton espace.');

  return {
    itemId: content.id,
    itemTitle: content.title,
    creatorId: content.creator_id,
    creatorName: content.creator_name,
    amount: Number(content.price),
    currency: content.currency,
  };
}

function intentResult(payment: StoredPayment): PaymentIntentResult {
  if (['failed', 'cancelled', 'expired', 'refunded'].includes(payment.status)) {
    throw new ApiError(409, 'PAYMENT_CLOSED', 'Cette tentative de paiement est terminée. Relance un nouveau paiement.');
  }
  return {
    providerReference: payment.providerReference,
    status: payment.status === 'succeeded' ? 'succeeded' : 'pending',
    checkoutUrl: payment.checkoutUrl,
    demo: payment.method.provider === 'demo',
  };
}

export async function createServerPayment(input: PaymentIntentInput, idempotencyKey: string): Promise<PaymentIntentResult> {
  const existing = await paymentStore.findByIdempotencyKey(idempotencyKey);
  if (existing) {
    if (existing.buyerId !== input.buyerId) throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', 'Clé d’idempotence déjà utilisée.');
    return intentResult(existing);
  }

  const content = await loadCanonicalContent(input);
  const country = paymentCountries.find((item) => item.code === input.countryCode)!;
  if (!paymentMethodsFor(country, content.currency).some((method) => method.id === input.method.id)) {
    throw new ApiError(400, 'UNSUPPORTED_METHOD', `Le Mobile Money en ${country.currency} n’est pas disponible pour un contenu vendu en ${content.currency}. Choisis la carte ou la crypto.`);
  }
  const platformFee = Math.round(content.amount * PLATFORM_COMMISSION_RATE);
  const provider = getConfiguredProvider(input.method.provider);
  const payment: StoredPayment = {
    id: crypto.randomUUID(),
    idempotencyKey,
    orderId: crypto.randomUUID(),
    orderReference: `KR-ORDER-${crypto.randomUUID()}`,
    itemType: input.itemType,
    itemId: content.itemId,
    itemTitle: content.itemTitle,
    productId: content.itemId,
    productTitle: content.itemTitle,
    creatorId: content.creatorId,
    creatorName: content.creatorName,
    buyerId: input.buyerId,
    countryCode: input.countryCode,
    currency: content.currency,
    amount: content.amount,
    platformFee,
    creatorNet: content.amount - platformFee,
    method: { ...input.method, provider: provider.id },
    status: 'pending',
    providerReference: `kreya-${provider.id}-${crypto.randomUUID()}`,
    createdAt: new Date().toISOString(),
    metadata: {
      customerEmail: input.customerEmail,
      customerPhone: input.customerPhone,
      chargeCurrency: input.method.kind === 'mobile_money' ? chargeCurrencyFor(country, content.currency) : content.currency,
    },
  };

  const stored = await paymentStore.createPending(payment);
  // Deux requêtes simultanées avec la même clé : la première enregistrée gagne.
  if (stored.id !== payment.id) {
    if (stored.buyerId !== input.buyerId) throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', 'Clé d’idempotence déjà utilisée.');
    return intentResult(stored);
  }

  try {
    const checkout = await provider.createCheckout({ payment, customerEmail: input.customerEmail, customerPhone: input.customerPhone });
    const updated = checkout.providerPaymentId || checkout.checkoutUrl
      ? await paymentStore.updateProviderDetails(payment.providerReference, { providerPaymentId: checkout.providerPaymentId, checkoutUrl: checkout.checkoutUrl })
      : stored;
    return intentResult(updated ?? stored);
  } catch (error) {
    await paymentStore.updateStatus(payment.providerReference, 'failed');
    throw error;
  }
}

/** Applique un état confirmé par le prestataire, après contrôle du montant et de la devise. */
export async function applyProviderState(payment: StoredPayment, state: ProviderPaymentState) {
  if (state.status === 'succeeded') {
    const amountMismatch = state.amount !== undefined && state.amount < payment.amount;
    const currencyMismatch = state.currency !== undefined && state.currency.toUpperCase() !== chargeCurrency(payment).toUpperCase();
    if (amountMismatch || currencyMismatch) {
      console.error(`Paiement ${payment.providerReference} : montant ou devise différent de la commande.`);
      throw new ApiError(409, 'AMOUNT_MISMATCH', 'Le montant encaissé ne correspond pas à la commande.');
    }
  }
  return paymentStore.updateStatus(payment.providerReference, state.status, { paymentProviderFee: state.paymentProviderFee });
}

/** Rattrape un webhook perdu : l’acheteur qui attend déclenche une vérification auprès du prestataire. */
export async function refreshPendingPayment(payment: StoredPayment) {
  if (payment.status !== 'pending' && payment.status !== 'processing') return payment;
  const verify = getProviderAdapter(payment.method.provider)?.verifyPayment;
  if (!verify) return payment;
  try {
    const state = await verify(payment);
    // Un échec peut être suivi d’un nouvel essai sur la même page : seul le webhook ferme le paiement.
    return state.status === 'succeeded' ? await applyProviderState(payment, state) ?? payment : payment;
  } catch (error) {
    console.error('Vérification du paiement impossible.', error instanceof Error ? error.message : error);
    return payment;
  }
}
