import { Pressable, StyleSheet, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import type { StatusCard } from '@/features/passenger/booking-status';
import { colors, radii, spacing } from '@/theme/tokens';

const toneStyle = {
  waiting: { borderColor: colors.indigoLine, backgroundColor: colors.surface, icon: 'clock', iconColor: colors.indigo },
  good: { borderColor: colors.mintStrong, backgroundColor: colors.mint, icon: 'check', iconColor: colors.primaryPressed },
  ended: { borderColor: colors.dangerSoft, backgroundColor: colors.dangerSoft, icon: 'info', iconColor: colors.danger },
} as const;

/**
 * The passenger's request on the home screen: what state it is in and the one
 * thing to do next. `compact` while the keyboard is open keeps it to one line.
 */
export function BookingStatusCard({ card, compact = false, onAction, onDismiss }: { card: StatusCard; compact?: boolean; onAction: () => void; onDismiss?: () => void }) {
  const tone = toneStyle[card.tone];
  return (
    <View style={[styles.card, { borderColor: tone.borderColor, backgroundColor: tone.backgroundColor }]} accessibilityLiveRegion="polite">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${card.title}. ${card.detail}. ${card.actionLabel}`}
        onPress={onAction}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
        <AppIcon name={tone.icon} size={20} color={tone.iconColor} />
        <View style={styles.grow}>
          <AppText size={15} weight="800" numberOfLines={1}>{card.title}</AppText>
          {compact ? null : <AppText size={13} tone="secondary" numberOfLines={1}>{card.detail}</AppText>}
          {compact ? null : <AppText size={13} weight="800" style={{ color: tone.iconColor }}>{card.actionLabel} ›</AppText>}
        </View>
      </Pressable>
      {onDismiss ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Мэдэгдлийг хаах" onPress={onDismiss} style={styles.close}>
          <AppIcon name="close" size={18} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', borderRadius: radii.lg, borderWidth: 1.5 },
  main: { flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  grow: { flex: 1, gap: 2 },
  pressed: { opacity: 0.7 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
