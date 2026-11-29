import { StyleSheet, View } from 'react-native';

import { colors, radii, spacing } from '@/theme/tokens';
import { AppText } from './AppText';

type Props = { valueKg: number; compact?: boolean };

export function ImpactCard({ valueKg, compact = false }: Props) {
  const positive = valueKg >= 0;
  return (
    <View style={[styles.card, compact && styles.compact]}>
      <AppText tone="inverse" size={12} weight="800">Тооцоолсон CO₂ {positive ? 'хэмнэлт' : 'нэмэгдэл'}</AppText>
      <AppText tone="inverse" size={compact ? 24 : 30} weight="900">{positive ? '+' : ''}{valueKg.toFixed(2)} кг</AppText>
      <AppText tone="inverse" size={11}>Тооцоолсон үнэлгээ, хэмжсэн үр дүн биш</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.primaryDark, borderRadius: radii.lg, padding: spacing.xl, gap: spacing.xs },
  compact: { padding: spacing.lg },
});
