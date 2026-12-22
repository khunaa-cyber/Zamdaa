import { Pressable, StyleSheet, View } from 'react-native';

import type { DriverSummary } from '@/features/drivers/types';
import { formatMnt } from '@/features/ui/format';
import { colors, radii, shadows, spacing } from '@/theme/tokens';
import { AppText } from './AppText';
import { StatusBadge } from './StatusBadge';

type Props = { driver: DriverSummary; fareMnt: number; distanceKm?: number; selected?: boolean; onPress?: () => void };

export function DriverCard({ driver, fareMnt, distanceKm, selected, onPress }: Props) {
  return (
    <Pressable
      accessibilityLabel={`${driver.name}, ${formatMnt(fareMnt)}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, selected && styles.selected, pressed && styles.pressed]}>
      <View style={styles.avatar}><AppText size={20} weight="900" tone="primary">{driver.name.slice(0, 1)}</AppText></View>
      <View style={styles.info}>
        <View style={styles.nameRow}>
          <AppText weight="900">{driver.name} · үнэлгээ {driver.rating}</AppText>
          <StatusBadge label={driver.verified ? 'Баталгаажсан' : 'Шалгагдаагүй'} tone={driver.verified ? 'neutral' : 'warning'} />
        </View>
        <AppText size={12} tone="secondary">{driver.vehicle} · {driver.plateNumber}</AppText>
        <AppText size={12}>{driver.arrivalMinutes} мин · {(distanceKm ?? driver.sharedDistanceKm).toFixed(1)} км · {driver.availableSeats} суудал</AppText>
      </View>
      <View style={styles.fare}>
        <AppText size={11} tone="secondary">Хөлс</AppText>
        <AppText size={18} weight="900">{formatMnt(fareMnt)}</AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, ...shadows.card },
  selected: { borderColor: colors.primary, borderWidth: 2 },
  pressed: { opacity: 0.84 },
  avatar: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mint },
  info: { flex: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs },
  fare: { alignItems: 'flex-end' },
});
