import { StyleSheet, View } from 'react-native';

import { colors, radii, spacing } from '@/theme/tokens';
import { AppText } from './AppText';

export function CountdownTimer({ seconds, label }: { seconds: number; label: string }) {
  const formatted = seconds >= 60
    ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
    : `${seconds} сек`;
  return (
    <View accessibilityLabel={`${label} ${formatted}`} style={styles.badge}>
      <AppText tone="inverse" size={12} weight="800">{label}</AppText>
      <AppText tone="inverse" size={12} weight="900" style={styles.time}>{formatted}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.primaryDark, borderRadius: radii.pill, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  time: { color: colors.accent },
});
