import type { PaymentStatus, WithdrawalRequest, WithdrawalStatus } from '@/types/payment';

export const paymentStatusLabels: Record<PaymentStatus, string> = {
  pending: 'En attente',
  processing: 'En traitement',
  succeeded: 'Payé',
  failed: 'Échoué',
  cancelled: 'Annulé',
  expired: 'Expiré',
  refunded: 'Remboursé',
};

export const withdrawalStatusLabels: Record<WithdrawalStatus, string> = {
  pending: 'En vérification',
  approved: 'Validé, envoi en cours',
  rejected: 'Refusé',
  paid: 'Versé',
  cancelled: 'Annulé',
};

export const withdrawalMethodLabels: Record<WithdrawalRequest['method'], string> = {
  wave: 'Wave',
  orange_money: 'Orange Money',
  free_money: 'Free Money',
  mobile_money: 'Mobile Money',
  bank: 'Compte bancaire',
  bank_transfer: 'Compte bancaire',
  crypto: 'Wallet crypto',
  other: 'Autre',
};
