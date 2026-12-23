import { useStoredState } from '@/hooks/use-stored-state';
import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useSession } from '@/providers/session-provider';
import type { BuyerPayment } from '@/types/payment';
import { listMyPayments, paymentsEnabled } from '@/utils/payment-gateway';

const EMPTY_PAYMENTS: BuyerPayment[] = [];

/** Mes achats. Le serveur fait foi ; la copie locale permet de les relire hors ligne. */
export function usePayments() {
  const { user } = useSession();
  const key = `kreya.payments.${user?.id ?? 'guest'}`;
  const [payments, setPayments] = useStoredState(key, EMPTY_PAYMENTS);
  const { isLoading, error, reload } = useRemoteLoad(paymentsEnabled && user ? key : null, listMyPayments, setPayments);

  function savePayment(payment: BuyerPayment) {
    setPayments((current) => [payment, ...current.filter((item) => item.providerReference !== payment.providerReference)]);
  }

  return { payments, isLoading, error, reload, savePayment };
}
