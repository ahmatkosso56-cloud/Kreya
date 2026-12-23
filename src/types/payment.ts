export type PaymentMethodKind = 'mobile_money' | 'card' | 'crypto';
export type PaymentStatus = 'pending' | 'processing' | 'succeeded' | 'failed' | 'cancelled' | 'expired' | 'refunded';
export type PaymentProvider = 'paydunya' | 'cinetpay' | 'flutterwave' | 'wave_direct' | 'orange_money_direct' | 'card_gateway' | 'crypto_gateway' | 'demo';
export type PurchasableType = 'product' | 'course' | 'live' | 'replay' | 'community' | 'bundle';

export type PaymentMethod = {
  id: string;
  label: string;
  kind: PaymentMethodKind;
  provider: PaymentProvider;
};

export type PaymentCountry = {
  code: string;
  name: string;
  currency: string;
  currencyName: string;
  methods: PaymentMethod[];
};

export type PaymentTransaction = {
  id: string;
  productId: string;
  productTitle: string;
  itemType: PurchasableType;
  itemId: string;
  itemTitle: string;
  creatorName: string;
  buyerId: string;
  countryCode: string;
  currency: string;
  amount: number;
  platformFee: number;
  creatorNet: number;
  method: PaymentMethod;
  status: PaymentStatus;
  providerReference: string;
  orderId?: string;
  orderReference?: string;
  createdAt: string;
  paidAt?: string;
};

/** Paiement vu par l’acheteur, tel que renvoyé par le serveur. */
export type BuyerPayment = {
  id: string;
  itemType: PurchasableType;
  itemId: string;
  itemTitle: string;
  creatorName: string;
  countryCode: string;
  currency: string;
  amount: number;
  methodLabel: string;
  demo: boolean;
  status: PaymentStatus;
  providerReference: string;
  orderReference?: string;
  checkoutUrl?: string;
  createdAt: string;
  paidAt?: string;
};

export type WithdrawalStatus = 'pending' | 'approved' | 'rejected' | 'paid' | 'cancelled';

export type WithdrawalRequest = {
  id: string;
  amount: number;
  currency: string;
  destination: string;
  method: 'wave' | 'orange_money' | 'free_money' | 'bank_transfer' | 'other' | 'mobile_money' | 'bank' | 'crypto';
  status: WithdrawalStatus;
  createdAt: string;
};

export type PaymentIntentInput = {
  productId: string;
  productTitle: string;
  itemType: PurchasableType;
  itemId: string;
  itemTitle: string;
  creatorName: string;
  buyerId: string;
  countryCode: string;
  currency: string;
  amount: number;
  method: PaymentMethod;
  customerPhone?: string;
  customerEmail: string;
  promoCode?: string;
};

export type PaymentIntentResult = {
  providerReference: string;
  status: 'pending' | 'succeeded';
  checkoutUrl?: string;
  demo: boolean;
};
