import { ApiError } from '@/server/api-error';
import type { StoredPayment } from '@/server/payment-store';
import { secretsMatch, verifyHmacSignature } from '@/server/webhook-security';
import type { PaymentProvider, PaymentStatus } from '@/types/payment';

export type CheckoutRequest = {
  payment: StoredPayment;
  customerEmail: string;
  customerPhone?: string;
};

export type CheckoutResponse = {
  status: PaymentStatus;
  providerReference: string;
  providerPaymentId?: string;
  checkoutUrl?: string;
  paymentProviderFee?: number;
};

/** État d’un paiement tel que confirmé par le prestataire lui-même. */
export type ProviderPaymentState = {
  status: PaymentStatus;
  amount?: number;
  currency?: string;
  paymentProviderFee?: number;
};

export type PaymentProviderAdapter = {
  id: PaymentProvider;
  createCheckout(input: CheckoutRequest): Promise<CheckoutResponse>;
  /** Interroge l’API du prestataire. Absent : seule la notification signée fait foi. */
  verifyPayment?(payment: StoredPayment): Promise<ProviderPaymentState>;
};

export type ProviderNotification = {
  provider: PaymentProvider;
  reference: string;
  eventKey: string;
  /** Présent uniquement quand la signature couvre tout le contenu de la notification. */
  signedState?: ProviderPaymentState;
};

const providerIds: PaymentProvider[] = ['paydunya', 'cinetpay', 'flutterwave', 'wave_direct', 'orange_money_direct', 'card_gateway', 'crypto_gateway', 'demo'];

function env(name: string) {
  return process.env[name]?.trim();
}

function required(name: string, provider: PaymentProvider) {
  const value = env(name);
  if (!value) throw new ApiError(503, 'PROVIDER_NOT_CONFIGURED', `${provider} n’est pas configuré : variable ${name} manquante.`);
  return value;
}

function publicBaseUrl() {
  return env('PAYMENTS_PUBLIC_BASE_URL') ?? env('EXPO_PUBLIC_API_URL') ?? 'https://kreya.app';
}

function webhookUrl(provider: PaymentProvider) {
  return `${publicBaseUrl().replace(/\/$/, '')}/v1/payments/webhooks/${provider}`;
}

function returnUrl(payment: StoredPayment) {
  return `${publicBaseUrl().replace(/\/$/, '')}/payment-result?reference=${encodeURIComponent(payment.providerReference)}`;
}

/** La devise débitée peut être le XAF quand le contenu est en XOF (parité 1:1) ; le wallet reste en devise du contenu. */
export function chargeCurrency(payment: StoredPayment) {
  const value = payment.metadata?.chargeCurrency;
  return typeof value === 'string' && value ? value : payment.currency;
}

async function callProvider(provider: PaymentProvider, url: string, init: RequestInit) {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new ApiError(502, 'PROVIDER_UNAVAILABLE', `${provider} ne répond pas. Réessaie dans quelques instants.`);
  }
}

function numberOrUndefined(value: unknown) {
  const number = Number(value);
  return value === null || value === undefined || value === '' || !Number.isFinite(number) ? undefined : number;
}

async function parseJsonResponse(response: Response, provider: PaymentProvider) {
  const data = await response.json().catch(() => null) as Record<string, unknown> | null;
  if (!response.ok) throw new ApiError(502, 'PROVIDER_ERROR', `${provider} a refusé la demande (${response.status}).`);
  return data ?? {};
}

const demoProvider: PaymentProviderAdapter = {
  id: 'demo',
  async createCheckout({ payment }) {
    return { status: 'pending', providerReference: payment.providerReference, paymentProviderFee: 0 };
  },
};

const flutterwaveProvider: PaymentProviderAdapter = {
  id: 'flutterwave',
  async createCheckout({ payment, customerEmail, customerPhone }) {
    const secretKey = required('FLUTTERWAVE_SECRET_KEY', 'flutterwave');
    const response = await callProvider('flutterwave', 'https://api.flutterwave.com/v3/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secretKey}` },
      body: JSON.stringify({
        tx_ref: payment.providerReference,
        amount: payment.amount,
        currency: chargeCurrency(payment),
        redirect_url: returnUrl(payment),
        customer: { email: customerEmail, phonenumber: customerPhone, name: payment.buyerId },
        customizations: { title: 'Kreya', description: payment.itemTitle },
        meta: { kreyaPaymentId: payment.id, itemType: payment.itemType, itemId: payment.itemId },
      }),
    });
    const data = await parseJsonResponse(response, 'flutterwave');
    const nested = data.data as Record<string, unknown> | undefined;
    const checkoutUrl = typeof nested?.link === 'string' ? nested.link : undefined;
    if (!checkoutUrl) throw new ApiError(502, 'PROVIDER_ERROR', 'Flutterwave n’a pas retourné de lien de paiement.');
    return {
      status: 'pending',
      providerReference: payment.providerReference,
      providerPaymentId: nested?.id ? String(nested.id) : undefined,
      checkoutUrl,
    };
  },
  async verifyPayment(payment) {
    const secretKey = required('FLUTTERWAVE_SECRET_KEY', 'flutterwave');
    const response = await callProvider('flutterwave', `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(payment.providerReference)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    // Aucun essai de paiement n’existe encore pour cette référence.
    if (response.status === 400 || response.status === 404) return { status: 'pending' };
    const data = (await parseJsonResponse(response, 'flutterwave')).data as Record<string, unknown> | undefined;
    if (data?.tx_ref !== payment.providerReference) throw new ApiError(502, 'PROVIDER_ERROR', 'Réponse Flutterwave inattendue.');
    return {
      status: mapProviderStatus(data.status),
      amount: numberOrUndefined(data.amount),
      currency: typeof data.currency === 'string' ? data.currency : undefined,
      paymentProviderFee: numberOrUndefined(data.app_fee),
    };
  },
};

const cinetpayProvider: PaymentProviderAdapter = {
  id: 'cinetpay',
  async createCheckout({ payment, customerEmail, customerPhone }) {
    const apiKey = required('CINETPAY_API_KEY', 'cinetpay');
    const siteId = required('CINETPAY_SITE_ID', 'cinetpay');
    const response = await callProvider('cinetpay', 'https://api-checkout.cinetpay.com/v2/payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apikey: apiKey,
        site_id: siteId,
        transaction_id: payment.providerReference,
        amount: payment.amount,
        currency: chargeCurrency(payment),
        description: payment.itemTitle,
        return_url: returnUrl(payment),
        notify_url: webhookUrl('cinetpay'),
        customer_name: 'Client Kreya',
        customer_surname: payment.buyerId,
        customer_email: customerEmail,
        customer_phone_number: customerPhone,
        channels: 'ALL',
        metadata: JSON.stringify({ kreyaPaymentId: payment.id, itemType: payment.itemType, itemId: payment.itemId }),
      }),
    });
    const data = await parseJsonResponse(response, 'cinetpay');
    const nested = data.data as Record<string, unknown> | undefined;
    const checkoutUrl = typeof nested?.payment_url === 'string' ? nested.payment_url : undefined;
    if (!checkoutUrl) throw new ApiError(502, 'PROVIDER_ERROR', 'CinetPay n’a pas retourné de lien de paiement.');
    return { status: 'pending', providerReference: payment.providerReference, checkoutUrl };
  },
  async verifyPayment(payment) {
    const response = await callProvider('cinetpay', 'https://api-checkout.cinetpay.com/v2/payment/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apikey: required('CINETPAY_API_KEY', 'cinetpay'),
        site_id: required('CINETPAY_SITE_ID', 'cinetpay'),
        transaction_id: payment.providerReference,
      }),
    });
    const body = await parseJsonResponse(response, 'cinetpay');
    const data = body.data as Record<string, unknown> | null | undefined;
    return {
      status: mapProviderStatus(data?.status ?? (body.code === '00' ? 'accepted' : 'pending')),
      amount: numberOrUndefined(data?.amount),
      currency: typeof data?.currency === 'string' ? data.currency : undefined,
    };
  },
};

function paydunyaHeaders() {
  const publicKey = env('PAYDUNYA_PUBLIC_KEY');
  return {
    'Content-Type': 'application/json',
    'PAYDUNYA-MASTER-KEY': required('PAYDUNYA_MASTER_KEY', 'paydunya'),
    'PAYDUNYA-PRIVATE-KEY': required('PAYDUNYA_PRIVATE_KEY', 'paydunya'),
    'PAYDUNYA-TOKEN': required('PAYDUNYA_TOKEN', 'paydunya'),
    ...(publicKey ? { 'PAYDUNYA-PUBLIC-KEY': publicKey } : {}),
  };
}

const paydunyaProvider: PaymentProviderAdapter = {
  id: 'paydunya',
  async createCheckout({ payment, customerEmail }) {
    const response = await callProvider('paydunya', 'https://app.paydunya.com/api/v1/checkout-invoice/create', {
      method: 'POST',
      headers: paydunyaHeaders(),
      body: JSON.stringify({
        invoice: { total_amount: payment.amount, description: payment.itemTitle },
        store: { name: 'Kreya' },
        actions: { callback_url: webhookUrl('paydunya'), return_url: returnUrl(payment), cancel_url: returnUrl(payment) },
        custom_data: { kreya_reference: payment.providerReference, customer_email: customerEmail, item_type: payment.itemType, item_id: payment.itemId },
      }),
    });
    const data = await parseJsonResponse(response, 'paydunya');
    const checkoutUrl = typeof data.response_text === 'string' && data.response_text.startsWith('http')
      ? data.response_text
      : typeof data.token === 'string'
        ? `https://app.paydunya.com/checkout/invoice/${data.token}`
        : undefined;
    if (!checkoutUrl) throw new ApiError(502, 'PROVIDER_ERROR', 'PayDunya n’a pas retourné de lien de paiement.');
    return {
      status: 'pending',
      providerReference: payment.providerReference,
      providerPaymentId: typeof data.token === 'string' ? data.token : undefined,
      checkoutUrl,
    };
  },
  async verifyPayment(payment) {
    if (!payment.providerPaymentId) return { status: 'pending' };
    const response = await callProvider('paydunya', `https://app.paydunya.com/api/v1/checkout-invoice/confirm/${encodeURIComponent(payment.providerPaymentId)}`, { headers: paydunyaHeaders() });
    const data = await parseJsonResponse(response, 'paydunya');
    const invoice = data.invoice as Record<string, unknown> | undefined;
    const customData = data.custom_data as Record<string, unknown> | undefined;
    if (customData?.kreya_reference && customData.kreya_reference !== payment.providerReference) throw new ApiError(502, 'PROVIDER_ERROR', 'Réponse PayDunya inattendue.');
    return { status: mapProviderStatus(data.status), amount: numberOrUndefined(invoice?.total_amount) };
  },
};

function genericHostedProvider(id: 'card_gateway' | 'crypto_gateway'): PaymentProviderAdapter {
  const prefix = id === 'card_gateway' ? 'CARD_GATEWAY' : 'CRYPTO_GATEWAY';
  return {
    id,
    async createCheckout({ payment, customerEmail, customerPhone }) {
      const endpoint = required(`${prefix}_CHECKOUT_URL`, id);
      const secretKey = required(`${prefix}_SECRET_KEY`, id);
      const response = await callProvider(id, endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secretKey}` },
        body: JSON.stringify({
          reference: payment.providerReference,
          amount: payment.amount,
          currency: chargeCurrency(payment),
          description: payment.itemTitle,
          customerEmail,
          customerPhone,
          returnUrl: returnUrl(payment),
          webhookUrl: webhookUrl(id),
          metadata: { kreyaPaymentId: payment.id, itemType: payment.itemType, itemId: payment.itemId },
        }),
      });
      const data = await parseJsonResponse(response, id);
      const checkoutUrl = ['checkoutUrl', 'checkout_url', 'paymentUrl', 'payment_url', 'link', 'url']
        .map((key) => data[key])
        .find((value): value is string => typeof value === 'string');
      if (!checkoutUrl) throw new ApiError(502, 'PROVIDER_ERROR', `${id} n’a pas retourné de lien de paiement.`);
      return {
        status: 'pending',
        providerReference: payment.providerReference,
        providerPaymentId: data.id ? String(data.id) : undefined,
        checkoutUrl,
      };
    },
  };
}

const adapters: Record<PaymentProvider, PaymentProviderAdapter> = {
  demo: demoProvider,
  paydunya: paydunyaProvider,
  cinetpay: cinetpayProvider,
  flutterwave: flutterwaveProvider,
  card_gateway: genericHostedProvider('card_gateway'),
  crypto_gateway: genericHostedProvider('crypto_gateway'),
  wave_direct: genericHostedProvider('card_gateway'),
  orange_money_direct: genericHostedProvider('card_gateway'),
};

/** Le mode démo débloque du contenu sans argent : il est refusé en production sauf autorisation explicite. */
export function assertDemoAllowed() {
  if (process.env.NODE_ENV === 'production' && env('PAYMENTS_ALLOW_DEMO') !== 'true') {
    throw new ApiError(503, 'DEMO_DISABLED', 'Les paiements ne sont pas encore activés.');
  }
}

export function getConfiguredProvider(requestedProvider: PaymentProvider): PaymentProviderAdapter {
  const mode = (env('PAYMENTS_MODE') ?? 'demo').toLowerCase();
  if (mode === 'demo') {
    assertDemoAllowed();
    return demoProvider;
  }
  if (mode === 'auto') return adapters[requestedProvider];
  if (providerIds.includes(mode as PaymentProvider)) return adapters[mode as PaymentProvider];
  throw new ApiError(503, 'PROVIDER_NOT_CONFIGURED', `Mode de paiement inconnu : ${mode}.`);
}

export function getProviderAdapter(provider: PaymentProvider) {
  return adapters[provider];
}

function mapProviderStatus(value: unknown): PaymentStatus {
  const status = String(value ?? '').trim().toLowerCase();
  if (['successful', 'success', 'succeeded', 'completed', 'accepted', 'paid'].includes(status)) return 'succeeded';
  if (['cancelled', 'canceled'].includes(status)) return 'cancelled';
  if (status === 'expired') return 'expired';
  if (['refunded', 'refund'].includes(status)) return 'refunded';
  if (['failed', 'fail', 'refused', 'declined', 'rejected', 'error'].includes(status)) return 'failed';
  // Statut inconnu : on attend, on ne débloque rien et on n’annule rien.
  return 'processing';
}

function parseNotificationBody(rawBody: string, contentType: string): Record<string, unknown> {
  if (!contentType.includes('application/x-www-form-urlencoded')) {
    const value = JSON.parse(rawBody || '{}') as unknown;
    return value && typeof value === 'object' ? value as Record<string, unknown> : {};
  }
  // Format PHP : data[custom_data][kreya_reference]=…
  const result: Record<string, unknown> = Object.create(null);
  for (const [name, value] of new URLSearchParams(rawBody)) {
    const keys = name.replace(/\]/g, '').split('[');
    let target = result;
    keys.slice(0, -1).forEach((key) => {
      if (!target[key] || typeof target[key] !== 'object') target[key] = Object.create(null);
      target = target[key] as Record<string, unknown>;
    });
    target[keys[keys.length - 1]] = value;
  }
  if (typeof result.data === 'string' && result.data.startsWith('{')) result.data = JSON.parse(result.data);
  return result;
}

function requireReference(value: unknown, label: string) {
  const reference = typeof value === 'string' ? value.trim() : '';
  if (!reference || reference.length > 200) throw new ApiError(400, 'INVALID_WEBHOOK', `Référence ${label} manquante.`);
  return reference;
}

/**
 * Authentifie une notification. Tout secret manquant entraîne un refus : sans lui, n’importe qui
 * pourrait déclarer un paiement réussi.
 */
export async function parseProviderNotification(providerValue: string, request: Request): Promise<ProviderNotification> {
  if (!providerIds.includes(providerValue as PaymentProvider)) throw new ApiError(400, 'INVALID_PROVIDER', 'Prestataire invalide.');
  const provider = providerValue as PaymentProvider;
  const rawBody = await request.text();

  if (provider === 'demo' || provider === 'card_gateway' || provider === 'crypto_gateway') {
    const secretName = { demo: 'DEMO_WEBHOOK_SECRET', card_gateway: 'CARD_GATEWAY_WEBHOOK_SECRET', crypto_gateway: 'CRYPTO_GATEWAY_WEBHOOK_SECRET' }[provider];
    const signature = request.headers.get('X-Kreya-Signature');
    if (provider === 'demo') assertDemoAllowed();
    await verifyHmacSignature(env(secretName), rawBody, signature);
    const payload = parseNotificationBody(rawBody, 'application/json');
    const status = mapProviderStatus(payload.status);
    return {
      provider,
      reference: requireReference(payload.reference, 'de paiement'),
      eventKey: signature!,
      signedState: {
        status,
        amount: numberOrUndefined(payload.amount),
        currency: typeof payload.currency === 'string' ? payload.currency : undefined,
        paymentProviderFee: numberOrUndefined(payload.fee),
      },
    };
  }

  const payload = parseNotificationBody(rawBody, request.headers.get('Content-Type') ?? '');
  if (provider === 'flutterwave') {
    if (!secretsMatch(env('FLUTTERWAVE_WEBHOOK_SECRET'), request.headers.get('verif-hash'))) throw new ApiError(401, 'INVALID_SIGNATURE', 'Signature Flutterwave invalide.');
    const data = payload.data as Record<string, unknown> | undefined;
    return { provider, reference: requireReference(data?.tx_ref ?? payload.tx_ref ?? payload.txRef, 'Flutterwave'), eventKey: `${String(data?.id ?? payload.id ?? '')}:${String(data?.status ?? payload.status ?? '')}:${String(data?.tx_ref ?? '')}` };
  }

  // CinetPay ne signe pas le statut : la notification ne fait que déclencher une vérification auprès de son API.
  if (provider === 'cinetpay') {
    const reference = requireReference(payload.cpm_trans_id ?? payload.transaction_id, 'CinetPay');
    return { provider, reference, eventKey: `${reference}:${String(payload.cpm_trans_date ?? payload.cpm_payid ?? '')}:${String(payload.cpm_error_message ?? '')}` };
  }

  if (provider === 'paydunya') {
    const data = payload.data as Record<string, unknown> | undefined;
    const digest = await crypto.subtle.digest('SHA-512', new TextEncoder().encode(required('PAYDUNYA_MASTER_KEY', 'paydunya')));
    const expected = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
    if (!secretsMatch(expected, typeof data?.hash === 'string' ? data.hash : null)) throw new ApiError(401, 'INVALID_SIGNATURE', 'Signature PayDunya invalide.');
    const reference = requireReference((data?.custom_data as Record<string, unknown> | undefined)?.kreya_reference, 'PayDunya');
    return { provider, reference, eventKey: `${reference}:${String(data?.status ?? '')}` };
  }

  throw new ApiError(501, 'PROVIDER_ADAPTER_REQUIRED', 'Ce prestataire direct n’est pas encore branché.');
}
