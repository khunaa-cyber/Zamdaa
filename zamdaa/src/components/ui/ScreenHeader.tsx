import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { colors, spacing } from '@/theme/tokens';
import { AppText } from './AppText';
import { StatusBadge } from './StatusBadge';

type Props = { eyebrow?: string; title: string; back?: boolean; demo?: boolean; right?: React.ReactNode };

export function ScreenHeader({ eyebrow, title, back = false, demo = true, right }: Props) {
  return (
    <View style={styles.header}>
      {back ? (
        <Pressable accessibilityLabel="Буцах" accessibilityRole="button" hitSlop={12} onPress={() => router.back()} style={styles.back}>
          <AppText size={24} weight="800">‹</AppText>
        </Pressable>
      ) : null}
      <View style={styles.titleArea}>
        {eyebrow ? <AppText size={11} tone="secondary">{eyebrow}</AppText> : null}
        <AppText size={22} weight="900">{title}</AppText>
      </View>
      {right ?? (demo ? <StatusBadge label="Демо горим" tone="neutral" /> : null)}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.surface },
  titleArea: { flex: 1 },
});
