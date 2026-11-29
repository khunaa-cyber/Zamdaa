import { StyleSheet, View } from 'react-native';

import { colors, radii, spacing } from '@/theme/tokens';
import { AppText } from './AppText';

const pattern = [
  1, 1, 1, 0, 1, 0, 1, 1,
  1, 0, 1, 1, 0, 1, 0, 1,
  1, 1, 1, 0, 1, 1, 1, 0,
  0, 1, 0, 1, 0, 0, 1, 1,
  1, 0, 1, 1, 1, 0, 1, 0,
  0, 1, 1, 0, 1, 1, 0, 1,
  1, 0, 0, 1, 0, 1, 1, 1,
  1, 1, 0, 0, 1, 0, 1, 1,
] as const;

export function DemoQrCode() {
  return (
    <View style={styles.wrapper}>
      <View accessibilityLabel="Демо QPay QR код" style={styles.code}>
        {pattern.map((filled, index) => <View key={index} style={[styles.cell, filled ? styles.filled : null]} />)}
      </View>
      <AppText size={11} tone="secondary">Зөвхөн үзүүлэн · бодит QPay гүйлгээ биш</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { alignItems: 'center', gap: spacing.sm },
  code: { width: 168, height: 168, flexDirection: 'row', flexWrap: 'wrap', padding: 12, backgroundColor: colors.surface, borderRadius: radii.md },
  cell: { width: 18, height: 18, backgroundColor: colors.surface },
  filled: { backgroundColor: colors.primaryDark },
});
