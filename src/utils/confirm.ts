import { Alert } from 'react-native';

/** Demande une confirmation, dans le navigateur comme sur mobile. */
export function confirmAction({ title, message, confirmLabel, onConfirm }: { title: string; message?: string; confirmLabel: string; onConfirm: () => void }) {
  if (process.env.EXPO_OS === 'web') {
    if (globalThis.confirm([title, message].filter(Boolean).join('\n\n'))) onConfirm();
    return;
  }
  Alert.alert(title, message, [{ text: 'Annuler', style: 'cancel' }, { text: confirmLabel, style: 'destructive', onPress: onConfirm }]);
}

/** Message court. `Alert.alert` n’affiche rien dans un navigateur. */
export function showMessage(title: string, message: string, onClose?: () => void) {
  if (process.env.EXPO_OS === 'web') {
    globalThis.alert(`${title}\n\n${message}`);
    onClose?.();
    return;
  }
  Alert.alert(title, message, [{ text: 'OK', onPress: onClose }]);
}
