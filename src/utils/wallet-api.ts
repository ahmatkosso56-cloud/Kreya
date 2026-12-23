import type { WithdrawalRequest } from '@/types/payment';
import { apiEnabled, apiRequest as request } from '@/utils/api-client';

export type RemoteWalletTransaction = {
  id: string;
  kind: string;
  amount: number;
  currency: string;
  status: string;
  description: string;
  itemTitle?: string;
  saleAmount?: number;
  platformFee?: number;
  refunded?: boolean;
  createdAt: string;
};

export type RemoteWallet = {
  available: number;
  pending: number;
  pendingBalance: number;
  pendingWithdrawalBalance: number;
  debtBalance: number;
  maxWithdrawable: number;
  total: number;
  totalWithdrawn: number;
  currency: string;
  withdrawals: WithdrawalRequest[];
  transactions: RemoteWalletTransaction[];
};

export const walletApi = {
  enabled: apiEnabled,
  get() { return request<RemoteWallet>('/v1/wallet'); },
  withdraw(input: Pick<WithdrawalRequest, 'amount' | 'currency' | 'destination' | 'method'>) {
    return request<WithdrawalRequest>('/v1/withdrawals', { method: 'POST', body: JSON.stringify(input) });
  },
};
