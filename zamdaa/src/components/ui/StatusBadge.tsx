import { StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '@/theme/tokens';
export function StatusBadge({ label, tone = 'positive' }: { label: string; tone?: 'positive' | 'warning' | 'neutral' }) {
  return <View style={[styles.badge, tone === 'warning' && styles.warning, tone === 'neutral' && styles.neutral]}><Text style={[styles.text, tone !== 'positive' && styles.darkText]}>{label}</Text></View>;
}
const styles = StyleSheet.create({ badge: { alignSelf: 'flex-start', backgroundColor: colors.primaryDark, borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: 6 }, warning: { backgroundColor: colors.warningSoft }, neutral: { backgroundColor: colors.mint }, text: { color: colors.surface, fontSize: 11, fontWeight: '800' }, darkText: { color: colors.primaryDark } });
