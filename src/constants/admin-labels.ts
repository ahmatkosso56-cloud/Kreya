import type { AdminTone } from '@/components/admin/status-badge';
import { paymentStatusLabels } from '@/constants/payment-labels';

type Label = { label: string; tone: AdminTone };
export const badge = (map: Record<string, Label>, value: string): Label => map[value] ?? { label: value, tone: 'neutral' };

export const paymentBadges: Record<string, Label> = {
  pending: { label: paymentStatusLabels.pending, tone: 'warning' },
  processing: { label: paymentStatusLabels.processing, tone: 'warning' },
  succeeded: { label: paymentStatusLabels.succeeded, tone: 'success' },
  failed: { label: paymentStatusLabels.failed, tone: 'danger' },
  cancelled: { label: paymentStatusLabels.cancelled, tone: 'danger' },
  expired: { label: paymentStatusLabels.expired, tone: 'danger' },
  refunded: { label: paymentStatusLabels.refunded, tone: 'neutral' },
};

export const withdrawalBadges: Record<string, Label> = {
  pending: { label: 'À vérifier', tone: 'warning' },
  approved: { label: 'Approuvé', tone: 'info' },
  paid: { label: 'Payé', tone: 'success' },
  rejected: { label: 'Refusé', tone: 'danger' },
  cancelled: { label: 'Annulé', tone: 'neutral' },
};

export const contentBadges: Record<string, Label> = {
  draft: { label: 'Brouillon', tone: 'neutral' },
  published: { label: 'En vente', tone: 'success' },
  archived: { label: 'Archivé', tone: 'warning' },
};

export const accountBadges: Record<string, Label> = {
  active: { label: 'Actif', tone: 'success' },
  suspended: { label: 'Suspendu', tone: 'danger' },
  deleted: { label: 'Supprimé', tone: 'neutral' },
};

export const reportBadges: Record<string, Label> = {
  pending: { label: 'À traiter', tone: 'warning' },
  reviewed: { label: 'En examen', tone: 'info' },
  dismissed: { label: 'Classé sans suite', tone: 'neutral' },
  actioned: { label: 'Contenu masqué', tone: 'danger' },
};

export const contentTypeLabels: Record<string, string> = {
  product: 'Produit',
  course: 'Formation',
  live: 'Live',
  replay: 'Replay',
  community: 'Communauté',
  bundle: 'Pack',
  community_group: 'Groupe',
  community_post: 'Publication',
  community_comment: 'Commentaire',
  review: 'Avis',
  lesson_question: 'Question de leçon',
  lesson_answer: 'Réponse de leçon',
  direct_message: 'Message privé',
};

export const reportReasonLabels: Record<string, string> = {
  scam: 'Arnaque',
  inappropriate: 'Contenu inapproprié',
  harassment: 'Harcèlement',
  copyright: 'Droits d’auteur',
  misinformation: 'Désinformation',
  other: 'Autre',
};

export const auditLabels: Record<string, string> = {
  withdrawal_approved: 'Retrait approuvé',
  withdrawal_rejected: 'Retrait refusé',
  withdrawal_paid: 'Retrait payé',
  withdrawal_destination_viewed: 'Coordonnées de retrait consultées',
  payment_refunded: 'Paiement remboursé',
  release_funds: 'Ventes devenues retirables',
  refund_reversal: 'Vente en sécurisation annulée',
  refund_debit: 'Remboursement déduit du wallet',
  debt_created: 'Dette créateur après remboursement',
  content_archived: 'Contenu archivé',
  content_published: 'Contenu remis en vente',
  creator_verified: 'Créateur vérifié',
  user_suspended: 'Compte suspendu',
  user_reactivated: 'Compte réactivé',
  report_reviewed: 'Signalement mis en examen',
  report_dismissed: 'Signalement classé',
  report_actioned: 'Contenu masqué après signalement',
};
