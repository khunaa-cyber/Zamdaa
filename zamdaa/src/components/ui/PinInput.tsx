import { StyleSheet, View } from 'react-native';

import { colors, radii, spacing } from '@/theme/tokens';
import { AppText } from './AppText';

export function PinInput({ pin, label = 'Аяллын PIN код' }: { pin: string; label?: string }) {
  return (
    <View style={styles.card}>
      <AppText tone="inverse" weight="800">{label}</AppText>
      <View style={styles.row}>
        {pin.split('').map((digit, index) => (
          <View key={`${digit}-${index}`} style={styles.digit}><AppText size={22} weight="900">{digit}</AppText></View>
        ))}
      </View>
      <AppText tone="inverse" size={11}>Суухаасаа өмнө жолоочид хэлнэ үү</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', backgroundColor: colors.primaryDark, borderRadius: radii.lg, padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
  digit: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md, backgroundColor: colors.surface },
});
