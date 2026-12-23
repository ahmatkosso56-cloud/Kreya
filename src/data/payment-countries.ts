import type { PaymentCountry, PaymentMethod, PaymentProvider } from '@/types/payment';

const card: PaymentMethod = { id: 'card', label: 'Carte Visa / Mastercard', kind: 'card', provider: 'card_gateway' };
const crypto: PaymentMethod = { id: 'crypto', label: 'Crypto (USDC / USDT)', kind: 'crypto', provider: 'crypto_gateway' };

function mobile(id: string, label: string, provider: PaymentProvider): PaymentMethod {
  return { id, label, kind: 'mobile_money', provider };
}

function country(code: string, name: string, currency: string, currencyName: string, methods: PaymentMethod[]): PaymentCountry {
  return { code, name, currency, currencyName, methods: [...methods, card, crypto] };
}

export const paymentCountries: PaymentCountry[] = [
  country('SN', 'Sénégal', 'XOF', 'Franc CFA', [mobile('wave-sn', 'Wave', 'paydunya'), mobile('orange-sn', 'Orange Money', 'paydunya'), mobile('free-sn', 'Free Money', 'paydunya')]),
  country('CI', 'Côte d’Ivoire', 'XOF', 'Franc CFA', [mobile('wave-ci', 'Wave', 'cinetpay'), mobile('orange-ci', 'Orange Money', 'cinetpay'), mobile('mtn-ci', 'MTN MoMo', 'cinetpay'), mobile('moov-ci', 'Moov Money', 'cinetpay')]),
  country('BJ', 'Bénin', 'XOF', 'Franc CFA', [mobile('mtn-bj', 'MTN MoMo', 'cinetpay'), mobile('moov-bj', 'Moov Money', 'cinetpay')]),
  country('BF', 'Burkina Faso', 'XOF', 'Franc CFA', [mobile('orange-bf', 'Orange Money', 'cinetpay'), mobile('moov-bf', 'Moov Money', 'cinetpay')]),
  country('ML', 'Mali', 'XOF', 'Franc CFA', [mobile('orange-ml', 'Orange Money', 'paydunya'), mobile('moov-ml', 'Moov Money', 'cinetpay')]),
  country('TG', 'Togo', 'XOF', 'Franc CFA', [mobile('tmoney-tg', 'TMoney', 'cinetpay'), mobile('flooz-tg', 'Flooz', 'cinetpay')]),
  country('NE', 'Niger', 'XOF', 'Franc CFA', [mobile('airtel-ne', 'Airtel Money', 'cinetpay'), mobile('zamani-ne', 'Zamani Cash', 'cinetpay')]),
  country('GN', 'Guinée', 'GNF', 'Franc guinéen', [mobile('orange-gn', 'Orange Money', 'cinetpay'), mobile('mtn-gn', 'MTN MoMo', 'cinetpay')]),
  country('CM', 'Cameroun', 'XAF', 'Franc CFA', [mobile('orange-cm', 'Orange Money', 'flutterwave'), mobile('mtn-cm', 'MTN MoMo', 'flutterwave')]),
  country('GA', 'Gabon', 'XAF', 'Franc CFA', [mobile('airtel-ga', 'Airtel Money', 'cinetpay'), mobile('moov-ga', 'Moov Money', 'cinetpay')]),
  country('CG', 'Congo-Brazzaville', 'XAF', 'Franc CFA', [mobile('airtel-cg', 'Airtel Money', 'flutterwave'), mobile('mtn-cg', 'MTN MoMo', 'flutterwave')]),
  country('CD', 'RDC', 'CDF', 'Franc congolais', [mobile('airtel-cd', 'Airtel Money', 'flutterwave'), mobile('orange-cd', 'Orange Money', 'flutterwave'), mobile('vodacom-cd', 'M-Pesa', 'flutterwave')]),
  country('TD', 'Tchad', 'XAF', 'Franc CFA', [mobile('airtel-td', 'Airtel Money', 'cinetpay'), mobile('moov-td', 'Moov Money', 'cinetpay')]),
  country('MG', 'Madagascar', 'MGA', 'Ariary', [mobile('mvola-mg', 'MVola', 'flutterwave'), mobile('orange-mg', 'Orange Money', 'flutterwave'), mobile('airtel-mg', 'Airtel Money', 'flutterwave')]),
  country('RW', 'Rwanda', 'RWF', 'Franc rwandais', [mobile('mtn-rw', 'MTN MoMo', 'flutterwave'), mobile('airtel-rw', 'Airtel Money', 'flutterwave')]),
  country('BI', 'Burundi', 'BIF', 'Franc burundais', [mobile('lumicash-bi', 'Lumicash', 'flutterwave'), mobile('ecocash-bi', 'EcoCash', 'flutterwave')]),
  country('MA', 'Maroc', 'MAD', 'Dirham marocain', []),
  country('DZ', 'Algérie', 'DZD', 'Dinar algérien', []),
  country('TN', 'Tunisie', 'TND', 'Dinar tunisien', []),
  country('MR', 'Mauritanie', 'MRU', 'Ouguiya', []),
  country('DJ', 'Djibouti', 'DJF', 'Franc djiboutien', []),
  country('KM', 'Comores', 'KMF', 'Franc comorien', []),
];

const CFA_CURRENCIES = ['XOF', 'XAF'];

/** Le franc CFA d’Afrique de l’Ouest et celui d’Afrique centrale ont la même valeur : on débite la devise locale. */
export function chargeCurrencyFor(country: PaymentCountry, contentCurrency: string) {
  return CFA_CURRENCIES.includes(country.currency) && CFA_CURRENCIES.includes(contentCurrency) ? country.currency : contentCurrency;
}

/** Le Mobile Money ne débite que la devise du pays : sans conversion, on ne le propose qu’à devise équivalente. */
export function paymentMethodsFor(country: PaymentCountry, contentCurrency: string) {
  const sameCurrency = chargeCurrencyFor(country, contentCurrency) === country.currency;
  return country.methods.filter((method) => method.kind !== 'mobile_money' || sameCurrency);
}

export function formatMoney(amount: number, currency = 'XOF') {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}
