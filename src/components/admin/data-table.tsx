import type React from 'react';
import { useState } from 'react';
import { Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { adminColors, adminRadius } from '@/components/admin/admin-theme';

export type AdminDataColumn<T> = {
  key: string;
  header: string;
  mobileLabel?: string;
  minWidth?: number;
  flex?: number;
  align?: 'left' | 'center' | 'right';
  hideOnMobile?: boolean;
  render: (row: T) => React.ReactNode;
};

const DEFAULT_COLUMN_WIDTH = 160;
const MIN_COLUMN_RATIO = 0.7;

export function DataTable<T>({
  rows,
  columns,
  getRowKey,
}: {
  rows: T[];
  columns: AdminDataColumn<T>[];
  getRowKey: (row: T) => string;
}) {
  const { width } = useWindowDimensions();
  const [available, setAvailable] = useState(0);
  const wanted = columns.reduce((sum, column) => sum + (column.minWidth ?? DEFAULT_COLUMN_WIDTH), 0);
  // Les colonnes se resserrent pour tenir dans la page ; trop étroit, chaque ligne devient une fiche.
  const ratio = available ? Math.min(1, (available - 2) / wanted) : 1;
  const asCards = width < 760 || ratio < MIN_COLUMN_RATIO;
  const columnWidth = (column: AdminDataColumn<T>) => Math.floor((column.minWidth ?? DEFAULT_COLUMN_WIDTH) * ratio);
  const measure = (event: LayoutChangeEvent) => setAvailable(event.nativeEvent.layout.width);

  if (asCards) {
    return (
      <View onLayout={measure} style={{ gap: 12 }}>
        {rows.map((row) => (
          <View key={getRowKey(row)} style={{ padding: 16, borderRadius: adminRadius.card, backgroundColor: adminColors.white, borderWidth: 1, borderColor: adminColors.border, gap: 13, boxShadow: adminColors.subtleShadow }}>
            {columns.filter((column) => !column.hideOnMobile).map((column) => (
              <View key={column.key} style={{ gap: 5 }}>
                <Text selectable style={{ color: adminColors.muted, fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 0.3 }}>{column.mobileLabel ?? column.header}</Text>
                <CellContent>{column.render(row)}</CellContent>
              </View>
            ))}
          </View>
        ))}
      </View>
    );
  }

  return (
    <View onLayout={measure}>
      <View style={{ borderRadius: adminRadius.card, overflow: 'hidden', backgroundColor: adminColors.white, borderWidth: 1, borderColor: adminColors.border, boxShadow: adminColors.subtleShadow }}>
        <View style={{ flexDirection: 'row', backgroundColor: adminColors.soft, borderBottomWidth: 1, borderBottomColor: adminColors.border }}>
          {columns.map((column) => (
            <View key={column.key} style={{ minWidth: 0, flexBasis: columnWidth(column), flexGrow: column.flex ?? 1, flexShrink: 1, paddingHorizontal: 14, paddingVertical: 12, alignItems: alignItems(column.align) }}>
              <Text selectable style={{ color: adminColors.deep, fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 0.35 }}>{column.header}</Text>
            </View>
          ))}
        </View>

        {rows.map((row) => (
          <View key={getRowKey(row)} style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: adminColors.border }}>
            {columns.map((column) => (
              <View key={column.key} style={{ minWidth: 0, flexBasis: columnWidth(column), flexGrow: column.flex ?? 1, flexShrink: 1, padding: 14, justifyContent: 'center', alignItems: alignItems(column.align) }}>
                <CellContent>{column.render(row)}</CellContent>
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

function CellContent({ children }: { children: React.ReactNode }) {
  if (typeof children === 'string' || typeof children === 'number') {
    return <Text selectable style={{ color: adminColors.text, fontWeight: '800' }}>{children}</Text>;
  }
  return <>{children}</>;
}

function alignItems(align: AdminDataColumn<unknown>['align']) {
  if (align === 'right') return 'flex-end';
  if (align === 'center') return 'center';
  return 'stretch';
}
