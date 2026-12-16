import { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { colors, radii, shadows, spacing } from '@/theme/tokens';

export function StatTile({ value, label, highlighted = false }: { value: string; label: string; highlighted?: boolean }) {
  return (
    <View style={[styles.tile, highlighted && styles.tileHighlighted]}>
      <AppText size={18} weight="900" numberOfLines={1} adjustsFontSizeToFit>{value}</AppText>
      <AppText size={11} tone="secondary">{label}</AppText>
    </View>
  );
}

export function SectionCard({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      {title ? <AppText size={13} weight="900" tone="secondary" style={styles.sectionTitle}>{title}</AppText> : null}
      {children}
    </View>
  );
}

type RowProps = { icon: IconName; title: string; detail?: string; last?: boolean };

export function MenuRow({ icon, title, detail, last, onPress }: RowProps & { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [styles.row, !last && styles.rowDivider, pressed && styles.pressed]}>
      <View style={styles.rowIcon}><AppIcon name={icon} size={18} color={colors.indigoBright} /></View>
      <View style={styles.flex}>
        <AppText weight="800">{title}</AppText>
        {detail ? <AppText size={12} tone="secondary">{detail}</AppText> : null}
      </View>
      <AppText size={20} tone="secondary">›</AppText>
    </Pressable>
  );
}

export function ToggleRow({ icon, title, detail, last, value, onValueChange }: RowProps & { value: boolean; onValueChange: (value: boolean) => void }) {
  return (
    <View style={[styles.row, !last && styles.rowDivider]}>
      <View style={styles.rowIcon}><AppIcon name={icon} size={18} color={colors.indigoBright} /></View>
      <View style={styles.flex}>
        <AppText weight="800">{title}</AppText>
        {detail ? <AppText size={12} tone="secondary">{detail}</AppText> : null}
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor={colors.surface}
      />
    </View>
  );
}

export function SegmentedControl<T extends string>({ options, value, onChange }: { options: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={[styles.segmentItem, active && styles.segmentActive]}>
            <AppText weight="900" style={active ? styles.segmentActiveText : undefined} tone={active ? 'primary' : 'secondary'}>{option.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, minHeight: 72, justifyContent: 'center', gap: 2, backgroundColor: colors.surface, borderRadius: radii.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderWidth: 1, borderColor: colors.border },
  tileHighlighted: { backgroundColor: colors.highlightSoft, borderColor: colors.highlight },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, marginBottom: spacing.md, ...shadows.card },
  sectionTitle: { paddingTop: spacing.sm, paddingBottom: spacing.xs },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  segment: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radii.pill, padding: 4, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md },
  segmentItem: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
  segmentActive: { backgroundColor: colors.highlight },
  segmentActiveText: { color: colors.primaryDark },
});
