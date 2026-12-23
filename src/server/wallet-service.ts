import { configuredAdminEmails } from '@/server/admin-auth';
import { database } from '@/server/database';
import { sendAdminWithdrawalEmail, sendWithdrawalRequestedEmail } from '@/server/email-service';
import { ApiError } from '@/server/http';
import { encryptSensitive } from '@/server/sensitive-data';
import { releaseEligibleCreatorFunds } from '@/server/settlement-service';

type WalletRow = {
  id: string;
  available_balance: string | number;
  pending_balance: string | number;
  pending_withdrawal_balance: string | number;
  debt_balance: string | number;
  total_earned: string | number;
  total_withdrawn: string | number;
  currency: string;
};

type WithdrawalRow = {
  id: string;
  amount: string | number;
  currency: string;
  method: string;
  status: string;
  requested_at?: string | Date;
  created_at: string | Date;
};

type WalletTransactionRow = {
  id: string;
  kind: string;
  amount: string | number;
  currency: string;
  status: string;
  description: string;
  created_at: string | Date;
  item_title?: string | null;
  sale_amount?: string | number | null;
  platform_fee?: string | number | null;
  payment_status?: string | null;
};

const withdrawalMethods = ['wave', 'orange_money', 'free_money', 'bank_transfer', 'other', 'mobile_money', 'bank', 'crypto'];

function normalizeWithdrawalMethod(method: string) {
  const normalized = method.trim().toLowerCase();
  if (!withdrawalMethods.includes(normalized)) throw new ApiError(400, 'INVALID_METHOD', 'Méthode de retrait invalide.');
  return normalized;
}

export async function getWallet(userId: string) {
  const sql = database();
  // Les ventes arrivées à échéance passent en « disponible » à la consultation, sans attendre la tâche planifiée.
  await releaseEligibleCreatorFunds({ creatorId: userId });
  const wallets = await sql`
    SELECT id, available_balance, pending_balance, pending_withdrawal_balance, debt_balance, total_earned, total_withdrawn, currency
    FROM creator_wallets
    WHERE creator_id = ${userId}
    LIMIT 1
  ` as WalletRow[];
  const wallet = wallets[0] ?? {
    id: '',
    available_balance: 0,
    pending_balance: 0,
    pending_withdrawal_balance: 0,
    debt_balance: 0,
    total_earned: 0,
    total_withdrawn: 0,
    currency: 'XOF',
  };

  const [withdrawals, transactions] = await Promise.all([
    sql`SELECT id, amount, currency, method, status, requested_at, created_at FROM withdrawals WHERE creator_id = ${userId} OR user_id = ${userId} ORDER BY requested_at DESC, created_at DESC LIMIT 50`,
    sql`
      SELECT we.id, we.kind, we.amount, we.currency, we.status, we.description, we.created_at,
             p.item_title, p.amount AS sale_amount, p.platform_fee, p.status AS payment_status
      FROM wallet_entries we
      LEFT JOIN payments p ON p.id = we.payment_id
      WHERE we.user_id = ${userId}
      ORDER BY we.created_at DESC
      LIMIT 50
    `,
  ]) as [WithdrawalRow[], WalletTransactionRow[]];

  return {
    available: Number(wallet.available_balance),
    pending: Number(wallet.pending_withdrawal_balance),
    pendingBalance: Number(wallet.pending_balance),
    pendingWithdrawalBalance: Number(wallet.pending_withdrawal_balance),
    debtBalance: Number(wallet.debt_balance),
    maxWithdrawable: Math.max(0, Number(wallet.available_balance) - Number(wallet.debt_balance)),
    total: Number(wallet.total_earned),
    totalWithdrawn: Number(wallet.total_withdrawn),
    currency: wallet.currency,
    withdrawals: withdrawals.map((item) => ({
      id: String(item.id),
      amount: Number(item.amount),
      currency: String(item.currency),
      method: String(item.method),
      status: String(item.status),
      destination: '',
      createdAt: new Date(String(item.requested_at ?? item.created_at)).toISOString(),
    })),
    transactions: transactions.map((item) => ({
      id: String(item.id),
      kind: String(item.kind),
      amount: Number(item.amount),
      currency: String(item.currency),
      status: String(item.status),
      description: String(item.description || item.item_title || ''),
      itemTitle: item.item_title ? String(item.item_title) : undefined,
      saleAmount: item.sale_amount == null ? undefined : Number(item.sale_amount),
      platformFee: item.platform_fee == null ? undefined : Number(item.platform_fee),
      refunded: item.payment_status === 'refunded',
      createdAt: new Date(String(item.created_at)).toISOString(),
    })),
  };
}

export async function createWithdrawal(userId: string, input: { amount: number; currency?: string; method: string; destination: string }) {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new ApiError(400, 'INVALID_AMOUNT', 'Montant de retrait invalide.');
  const method = normalizeWithdrawalMethod(input.method);
  if (input.destination.trim().length < 5 || input.destination.length > 300) throw new ApiError(400, 'INVALID_DESTINATION', 'Destination de retrait invalide.');

  const encrypted = await encryptSensitive(input.destination.trim());
  const sql = database();
  await releaseEligibleCreatorFunds({ creatorId: userId });
  const wallets = await sql`SELECT currency FROM creator_wallets WHERE creator_id = ${userId} LIMIT 1` as { currency: string }[];
  const currency = wallets[0]?.currency;
  if (!currency) throw new ApiError(409, 'INSUFFICIENT_BALANCE', 'Solde disponible insuffisant.');
  if (input.currency && input.currency !== currency) throw new ApiError(400, 'CURRENCY_MISMATCH', `Ton wallet est en ${currency}.`);
  const rows = await sql.query(
      `WITH wallet AS (
      SELECT id FROM creator_wallets WHERE creator_id = $1
    ),
    locked AS (
      UPDATE creator_wallets cw
      SET available_balance = available_balance - $2,
          pending_withdrawal_balance = pending_withdrawal_balance + $2,
          updated_at = now()
      FROM wallet
      WHERE cw.id = wallet.id
        AND GREATEST(0, cw.available_balance - cw.debt_balance) >= $2
      RETURNING cw.id
    ),
    withdrawal AS (
      INSERT INTO withdrawals (user_id, creator_id, wallet_id, amount, currency, method, destination_encrypted, status, requested_at)
      SELECT $1, $1, locked.id, $2, $3, $4, $5, 'pending', now()
      FROM locked
      RETURNING id, wallet_id, amount, currency, method, status, requested_at
    ),
    entry AS (
      INSERT INTO wallet_entries (wallet_id, user_id, withdrawal_id, kind, amount, currency, status, description)
      SELECT wallet_id, $1, id, 'withdrawal_lock', -amount, currency, 'pending', 'Retrait demandé'
      FROM withdrawal
      ON CONFLICT DO NOTHING
      RETURNING id
    )
    SELECT id, amount, currency, method, status, requested_at FROM withdrawal`,
      [userId, input.amount, currency, method, encrypted],
  ) as { id: string; amount: string | number; currency: string; method: string; status: string; requested_at: string }[];

  if (!rows[0]) throw new ApiError(409, 'INSUFFICIENT_BALANCE', 'Solde disponible insuffisant.');
  const creators = await sql`SELECT name, email FROM users WHERE id = ${userId} LIMIT 1` as { name: string; email: string }[];
  if (creators[0]) {
    await Promise.all([
      sendWithdrawalRequestedEmail({
        creator: creators[0],
        money: { amount: Number(rows[0].amount), currency: rows[0].currency },
        method: rows[0].method,
      }),
      sendAdminWithdrawalEmail({
        adminEmails: configuredAdminEmails(),
        creator: creators[0],
        money: { amount: Number(rows[0].amount), currency: rows[0].currency },
        method: rows[0].method,
      }),
    ]);
  }
  return {
    id: rows[0].id,
    amount: Number(rows[0].amount),
    currency: rows[0].currency,
    method: rows[0].method,
    status: rows[0].status,
    destination: '',
    createdAt: new Date(rows[0].requested_at).toISOString(),
  };
}
