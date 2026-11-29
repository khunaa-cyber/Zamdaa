import { StyleSheet, View } from 'react-native';

import { colors, radii, spacing } from '@/theme/tokens';
import { AppText } from './AppText';

type Row = { label: string; value: string; emphasized?: boolean; positive?: boolean };
type Props = { rows: readonly Row[]; totalLabel: string; total: string };

export function FareBreakdown({ rows, totalLabel, total }: Props) {
  return (
    <View style={styles.card}>
      {rows.map((row) => (
        <View key={row.label} style={styles.row}>
          <AppText size={13} tone={row.emphasized ? 'primary' : 'secondary'} weight={row.emphasized ? '800' : '400'}>{row.label}</AppText>
          <AppText size={13} weight={row.emphasized ? '900' : '600'} style={row.positive ? styles.positive : undefined}>{row.value}</AppText>
        </View>
      ))}
      <View style={styles.divider} />
      <View style={styles.row}>
        <AppText weight="900">{totalLabel}</AppText>
        <AppText size={24} weight="900">{total}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.sm },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  positive: { color: colors.primary },
});
