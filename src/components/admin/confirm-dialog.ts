import { confirmAction } from '@/utils/confirm';

export function confirmAdminAction(title: string, message: string, onConfirm: () => void) {
  confirmAction({ title, message, confirmLabel: 'Confirmer', onConfirm });
}
