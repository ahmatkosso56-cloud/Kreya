import { Text } from 'react-native';

import { adminColors } from '@/components/admin/admin-theme';

export type AdminTone = 'success' | 'danger' | 'warning' | 'info' | 'neutral';

export function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: AdminTone }) {
  const colors = tone === 'success'
    ? { bg: adminColors.successSoft, fg: adminColors.success }
    : tone === 'danger'
      ? { bg: adminColors.dangerSoft, fg: adminColors.danger }
      : tone === 'warning'
        ? { bg: adminColors.warningSoft, fg: '#92400E' }
        : tone === 'info'
          ? { bg: adminColors.infoSoft, fg: adminColors.primary }
          : { bg: '#F4F1FA', fg: adminColors.muted };

  return (
    <Text selectable style={{ alignSelf: 'flex-start', paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, overflow: 'hidden', backgroundColor: colors.bg, color: colors.fg, fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 0.2 }}>
      {label}
    </Text>
  );
}
