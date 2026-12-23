import { apiEnabled, apiRequest as request } from '@/utils/api-client';

export type AdminDashboard = {
  payments: {
    succeeded: { count: number; amount: number };
    failed: { count: number; amount: number };
    pending: { count: number; amount: number };
  };
  totalSalesVolume: number;
  commissions: { gross: number; providerFees: number; net: number };
  creatorRevenue: number;
  walletAvailable: number;
  pendingWithdrawals: { count: number; amount: number };
  users: number;
  creators: number;
  publishedProducts: number;
  publishedCourses: number;
  publishedLives: number;
  publishedReplays: number;
  openReports: number;
};

export type AdminWithdrawal = {
  id: string;
  amount: number;
  currency: string;
  method: string;
  status: string;
  requestedAt: string;
  approvedAt: string | null;
  paidAt: string | null;
  rejectedAt: string | null;
  adminNote: string;
  rejectionReason: string;
  creator: { id: string; name: string; email: string };
  wallet: { available: number; pending: number; debtBalance: number; totalEarned: number; totalWithdrawn: number };
};

export type AdminPayment = {
  id: string;
  providerReference: string;
  orderReference: string;
  status: string;
  itemType: string;
  itemId: string;
  itemTitle: string;
  amount: number;
  currency: string;
  platformFee: number;
  creatorNet: number;
  providerFee: number;
  platformNet: number;
  provider: string;
  methodLabel: string;
  createdAt: string;
  paidAt: string | null;
  buyer: { id: string; name: string; email: string };
  creator: { id: string; name: string; email: string } | null;
};

export type AdminCommissionBucket = {
  processed: number;
  creatorNet: number;
  gross: number;
  providerFees: number;
  net: number;
  count: number;
};

export type AdminCommissions = {
  summary: AdminCommissionBucket;
  byDay: (AdminCommissionBucket & { period: string })[];
  byMonth: (AdminCommissionBucket & { period: string })[];
  byCreator: (AdminCommissionBucket & { creatorId: string; creatorName: string; creatorEmail: string })[];
  byContent: (AdminCommissionBucket & { contentType: string; contentId: string; title: string })[];
  byType: (AdminCommissionBucket & { contentType: string })[];
};

export type AdminCreator = {
  id: string;
  name: string;
  email: string;
  status: string;
  createdAt: string;
  emailVerified: boolean;
  shopName: string;
  slug: string;
  country: string;
  verified: boolean;
  verifiedAt: string | null;
  bio: string;
  walletAvailable: number;
  /** Ventes encaissées mais pas encore retirables (délai de 7 jours). */
  pendingBalance: number;
  pendingWithdrawalBalance: number;
  /** Dette après un remboursement : elle est déduite des prochains gains. */
  debtBalance: number;
  maxWithdrawable: number;
  totalEarned: number;
  totalWithdrawn: number;
  productsCount: number;
  coursesCount: number;
  livesCount: number;
  replaysCount: number;
  salesCount: number;
  salesVolume: number;
};

export type AdminCreatorDetail = {
  creator: AdminCreator;
  contents: { id: string; type: string; title: string; status: string; price: number; currency: string; createdAt: string; salesCount: number; revenue: number }[];
  payments: { id: string; itemType: string; itemTitle: string; amount: number; creatorNet: number; platformFee: number; currency: string; status: string; createdAt: string; paidAt: string | null }[];
  withdrawals: { id: string; amount: number; currency: string; method: string; status: string; requestedAt: string; approvedAt: string | null; paidAt: string | null; rejectedAt: string | null }[];
  reports: { id: string; targetType: string; targetId: string; reason: string; status: string; createdAt: string }[];
  activity: { kind: string; amount: number; currency: string; status: string; description: string; createdAt: string; availableAt: string | null; releasedAt: string | null }[];
  nextReleases: { id: string; amount: number; currency: string; itemTitle: string; availableAt: string }[];
  refunds: { kind: string; amount: number; currency: string; description: string; createdAt: string }[];
  communities: { id: string; name: string; visibility: string; status: string; price: number; currency: string; memberCount: number; postCount: number; restricted: boolean; createdAt: string }[];
};

export type AdminContent = {
  id: string;
  title: string;
  price: number;
  currency: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  salesCount: number;
  enrollmentsCount?: number;
  revenue: number;
  restricted: boolean;
  creator: { id: string; name: string; email: string };
};

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
  emailVerified: boolean;
  isAdmin: boolean;
  productsCount: number;
  coursesCount: number;
  purchasesCount: number;
  paymentsCount: number;
  reportsMade: number;
  reportsReceived: number;
};

export type AdminReport = {
  id: string;
  targetType: string;
  targetId: string;
  targetTitle: string;
  reason: string;
  details: string;
  status: string;
  moderationStatus: string;
  reportCount: number;
  createdAt: string;
  updatedAt: string;
  reporter: { id: string; name: string; email: string };
  owner: { id: string; name: string; email: string } | null;
};

export type AdminAuditEvent = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  amount: number | null;
  amountBefore: number | null;
  amountAfter: number | null;
  currency: string | null;
  reason: string;
  createdAt: string;
  actor: { name: string; email: string } | null;
};

export type AdminListParams = { search?: string; status?: string; offset?: number };
export const ADMIN_PAGE_SIZE = 100;

function listQuery({ search, status, offset = 0 }: AdminListParams = {}) {
  const params = new URLSearchParams({ limit: String(ADMIN_PAGE_SIZE), offset: String(offset) });
  if (search?.trim()) params.set('q', search.trim());
  if (status && status !== 'all') params.set('status', status);
  return params.toString();
}

export const adminApi = {
  enabled: apiEnabled,
  dashboard() {
    return request<AdminDashboard>('/v1/admin/dashboard');
  },
  withdrawals(params?: AdminListParams) {
    return request<{ withdrawals: AdminWithdrawal[] }>(`/v1/admin/withdrawals?${listQuery(params)}`);
  },
  updateWithdrawal(id: string, input: { action: 'approve' | 'reject' | 'mark_paid'; adminNote?: string; rejectionReason?: string }) {
    return request<{ withdrawal: AdminWithdrawal }>(`/v1/admin/withdrawals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  payments(params?: AdminListParams) {
    return request<{ payments: AdminPayment[] }>(`/v1/admin/payments?${listQuery(params)}`);
  },
  audit(params?: AdminListParams) {
    return request<{ events: AdminAuditEvent[] }>(`/v1/admin/audit?${listQuery(params)}`);
  },
  withdrawalDestination(id: string) {
    return request<{ destination: string }>(`/v1/admin/withdrawals/${encodeURIComponent(id)}`);
  },
  refundPayment(id: string, reason: string) {
    return request<{ payment: AdminPayment }>(`/v1/admin/payments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'refund', reason }),
    });
  },
  commissions() {
    return request<AdminCommissions>('/v1/admin/commissions');
  },
  creators(params?: AdminListParams) {
    return request<{ creators: AdminCreator[] }>(`/v1/admin/creators?${listQuery(params)}`);
  },
  creatorDetail(id: string) {
    return request<{ detail: AdminCreatorDetail }>(`/v1/admin/creators/${encodeURIComponent(id)}`);
  },
  updateCreator(id: string, input: { action: 'verify' | 'unverify' | 'suspend' | 'reactivate' }) {
    return request<{ creator: AdminCreator }>(`/v1/admin/creators/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  products(params?: AdminListParams) {
    return request<{ products: AdminContent[] }>(`/v1/admin/products?${listQuery(params)}`);
  },
  updateProduct(id: string, input: { action: 'publish' | 'archive' | 'reactivate' }) {
    return request<{ product: AdminContent }>(`/v1/admin/products/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  courses(params?: AdminListParams) {
    return request<{ courses: AdminContent[] }>(`/v1/admin/courses?${listQuery(params)}`);
  },
  updateCourse(id: string, input: { action: 'publish' | 'archive' | 'reactivate' }) {
    return request<{ course: AdminContent }>(`/v1/admin/courses/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  users(params?: AdminListParams) {
    return request<{ users: AdminUser[] }>(`/v1/admin/users?${listQuery(params)}`);
  },
  updateUser(id: string, input: { action: 'suspend' | 'reactivate' }) {
    return request<{ user: AdminUser }>(`/v1/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  reports(params?: AdminListParams) {
    return request<{ reports: AdminReport[] }>(`/v1/admin/reports?${listQuery(params)}`);
  },
  updateReport(id: string, input: { action: 'review' | 'dismiss' | 'action' }) {
    return request<{ report: AdminReport }>(`/v1/admin/reports/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
};
