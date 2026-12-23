import { useState } from 'react';

import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import { walletApi, type RemoteWallet } from '@/utils/wallet-api';

const EMPTY_WALLET: RemoteWallet = {
  available: 0, pending: 0, pendingBalance: 0, pendingWithdrawalBalance: 0, debtBalance: 0, maxWithdrawable: 0,
  total: 0, totalWithdrawn: 0, currency: 'XOF', withdrawals: [], transactions: [],
};

export function useWallet() {
  const { user } = useSession();
  const [wallet, setWallet] = useState<RemoteWallet>(EMPTY_WALLET);
  const state = useRemoteLoad(walletApi.enabled && user ? `wallet.${user.id}` : null, () => walletApi.get(), setWallet);
  return { wallet, ...state };
}
