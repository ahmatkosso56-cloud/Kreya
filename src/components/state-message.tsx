import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';

type Props = { title: string; message?: string; icon?: string; actionLabel?: string; onAction?: () => void };

/** Écran ou liste vide, introuvable ou en erreur, avec une action possible. */
export function StateMessage({ title, message, icon, actionLabel, onAction }: Props) {
  return (
    <View style={{ margin: 20, padding: 28, borderRadius: 24, backgroundColor: palette.sand, alignItems: 'center', gap: 10 }}>
      {icon ? <Text style={{ fontSize: 36 }}>{icon}</Text> : null}
      <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900', textAlign: 'center' }}>{title}</Text>
      {message ? <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>{message}</Text> : null}
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={{ marginTop: 4, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 16, backgroundColor: palette.green }}>
          <Text style={{ color: palette.white, fontWeight: '900' }}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function LoadingView() {
  return <View style={{ flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.canvas }}><ActivityIndicator color={palette.green} size="large" /></View>;
}
