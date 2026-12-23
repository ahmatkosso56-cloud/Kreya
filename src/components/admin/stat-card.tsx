import { Text, View } from 'react-native';

import { adminColors, adminRadius } from '@/components/admin/admin-theme';
import type { AdminTone } from '@/components/admin/status-badge';

const iconColors: Record<AdminTone, { bg: string; fg: string }> = {
  success: { bg: adminColors.successSoft, fg: adminColors.success },
  danger: { bg: adminColors.dangerSoft, fg: adminColors.danger },
  warning: { bg: adminColors.warningSoft, fg: adminColors.warning },
  info: { bg: adminColors.infoSoft, fg: adminColors.primary },
  neutral: { bg: adminColors.soft, fg: adminColors.deep },
};

export function StatCard({ title, value, detail, icon = '•', tone = 'neutral', priority = false }: { title: string; value: string; detail?: string; icon?: string; tone?: AdminTone; priority?: boolean }) {
  const colors = iconColors[tone];
  return (
    <View style={{ flexGrow: 1, flexBasis: priority ? 300 : 230, padding: 18, borderRadius: adminRadius.card, backgroundColor: adminColors.white, borderWidth: 1, borderColor: priority ? adminColors.primary : adminColors.border, gap: 12, boxShadow: priority ? adminColors.cardShadow : adminColors.subtleShadow }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ width: 42, height: 42, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
          <Text selectable style={{ color: colors.fg, fontSize: 18, fontWeight: '900' }}>{icon}</Text>
        </View>
        {priority ? <Text selectable style={{ color: adminColors.primary, fontSize: 11, fontWeight: '900' }}>PRIORITÉ</Text> : null}
      </View>
      <View style={{ gap: 4 }}>
        <Text selectable style={{ color: adminColors.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 }}>{title}</Text>
        <Text selectable style={{ color: adminColors.text, fontSize: 27, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{value}</Text>
        {detail ? <Text selectable style={{ color: adminColors.muted, fontSize: 12, lineHeight: 17 }}>{detail}</Text> : null}
      </View>
    </View>
  );
}
