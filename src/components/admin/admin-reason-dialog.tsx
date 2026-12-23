import { useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';

import { AdminButton } from '@/components/admin/admin-button';
import { adminColors, adminRadius } from '@/components/admin/admin-theme';

export type AdminReasonRequest = {
  title: string;
  message: string;
  placeholder: string;
  confirmLabel: string;
  required: boolean;
  danger?: boolean;
  onConfirm: (reason: string) => void;
};

/** Confirmation d’une action sensible avec un motif gardé dans le journal. */
export function AdminReasonDialog({ request, onClose }: { request: AdminReasonRequest | null; onClose: () => void }) {
  return (
    <Modal visible={request !== null} transparent animationType="fade" onRequestClose={onClose}>
      {request ? <ReasonForm key={request.title} request={request} onClose={onClose} /> : null}
    </Modal>
  );
}

function ReasonForm({ request, onClose }: { request: AdminReasonRequest; onClose: () => void }) {
  const [reason, setReason] = useState('');
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(23, 19, 33, 0.45)' }}>
      <Pressable accessibilityLabel="Fermer" onPress={onClose} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
      <View style={{ width: '100%', maxWidth: 480, padding: 22, borderRadius: adminRadius.card, backgroundColor: adminColors.white, gap: 14 }}>
        <Text style={{ color: adminColors.text, fontSize: 20, fontWeight: '900' }}>{request.title}</Text>
        <Text style={{ color: adminColors.muted, lineHeight: 21 }}>{request.message}</Text>
        <TextInput accessibilityLabel={request.placeholder} value={reason} onChangeText={setReason} maxLength={500} multiline placeholder={request.placeholder} placeholderTextColor={adminColors.muted} style={{ minHeight: 90, borderRadius: adminRadius.control, borderWidth: 1, borderColor: adminColors.border, backgroundColor: adminColors.canvas, color: adminColors.text, padding: 14, textAlignVertical: 'top' }} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <AdminButton label="Annuler" onPress={onClose} />
          <AdminButton label={request.confirmLabel} variant={request.danger ? 'danger' : 'primary'} disabled={request.required && reason.trim().length < 5} onPress={() => { onClose(); request.onConfirm(reason.trim()); }} />
        </View>
      </View>
    </View>
  );
}
