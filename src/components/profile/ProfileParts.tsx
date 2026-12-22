import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { colors, radii, shadows, spacing } from '@/theme/tokens';

export function SectionCard({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      {title ? <AppText size={13} weight="900" tone="secondary" style={styles.sectionTitle}>{title}</AppText> : null}
      {children}
    </View>
  );
}

type RowProps = { icon: IconName; title: string; detail?: string; last?: boolean };

/** A white group of rows with hairline dividers, titled from outside like a settings list. */
export function ListCard({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      {title ? <AppText size={13} weight="700" tone="secondary" style={styles.groupTitle}>{title}</AppText> : null}
      <View style={styles.list}>{children}</View>
    </View>
  );
}

export function MenuRow({ icon, title, detail, last, onPress }: RowProps & { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={detail ? `${title}, ${detail}` : title} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <AppIcon name={icon} size={24} color={colors.textPrimary} />
      <View style={[styles.rowBody, !last && styles.rowDivider]}>
        <View style={styles.flex}>
          <AppText size={16}>{title}</AppText>
          {detail ? <AppText size={13} tone="secondary" numberOfLines={2}>{detail}</AppText> : null}
        </View>
        <AppIcon name="forward" size={18} color={colors.textSecondary} />
      </View>
    </Pressable>
  );
}

export function ToggleRow({ icon, title, detail, last, value, onValueChange }: RowProps & { value: boolean; onValueChange: (value: boolean) => void }) {
  return (
    <View style={styles.row}>
      <AppIcon name={icon} size={24} color={colors.textPrimary} />
      <View style={[styles.rowBody, !last && styles.rowDivider]}>
        <View style={styles.flex}>
          <AppText size={16}>{title}</AppText>
          {detail ? <AppText size={13} tone="secondary">{detail}</AppText> : null}
        </View>
        <Switch
          accessibilityLabel={title}
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: colors.border, true: colors.indigoBright }}
          thumbColor={colors.surface}
          // React Native Web paints the "on" thumb with its own colour unless told.
          {...WEB_SWITCH}
        />
      </View>
    </View>
  );
}

/** A red row for leaving the account; it never navigates, so it has no chevron. */
export function DangerRow({ icon, title, last, busy = false, onPress }: { icon: IconName; title: string; last?: boolean; busy?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ busy }} disabled={busy} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <AppIcon name={icon} size={24} color={colors.danger} />
      <View style={[styles.rowBody, !last && styles.rowDivider]}>
        <AppText size={16} style={styles.danger}>{busy ? 'Түр хүлээнэ үү…' : title}</AppText>
      </View>
    </Pressable>
  );
}

/** The person at the top of the profile: avatar, name with an edit button, phone that can be revealed, a short summary. */
export function ProfileIdentity({ name, initials, phone, maskedPhone, summary, badge, onEdit }: { name: string; initials: string; phone: string | null; maskedPhone: string; summary: string; badge?: string; onEdit: () => void }) {
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.identity}>
      <View style={styles.avatar}><AppText size={40} weight="800" style={styles.avatarText}>{initials}</AppText></View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${name}, профайл засах`} onPress={onEdit} style={({ pressed }) => [styles.nameRow, pressed && styles.pressed]}>
        <AppText size={24} weight="800" numberOfLines={1} style={styles.name}>{name}</AppText>
        <AppIcon name="edit" size={20} color={colors.textSecondary} />
      </Pressable>
      {phone ? (
        <Pressable accessibilityRole="button" accessibilityLabel={shown ? 'Утасны дугаарыг нуух' : 'Утасны дугаарыг харах'} onPress={() => setShown((value) => !value)} style={styles.phoneRow}>
          <AppText size={16} tone="secondary">{shown ? phone : maskedPhone}</AppText>
          <AppIcon name={shown ? 'eyeSlash' : 'eye'} size={20} color={colors.textSecondary} />
        </Pressable>
      ) : <AppText size={16} tone="secondary">{maskedPhone}</AppText>}
      <AppText size={14} tone="secondary">{summary}</AppText>
      {badge ? <View style={styles.badge}><AppIcon name="check" size={12} color={colors.primaryPressed} /><AppText size={12} weight="700" style={styles.badgeText}>{badge}</AppText></View> : null}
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

/** Web-only prop (react-native-web), kept out of the native type. */
const WEB_SWITCH: object = Platform.OS === 'web' ? { activeThumbColor: colors.surface } : {};

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, marginBottom: spacing.md, ...shadows.card },
  sectionTitle: { paddingTop: spacing.sm, paddingBottom: spacing.xs },
  group: { marginBottom: spacing.lg },
  groupTitle: { paddingHorizontal: spacing.xs, paddingBottom: spacing.xs },
  list: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingLeft: spacing.lg },
  rowBody: { flex: 1, minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingRight: spacing.lg },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.handle },
  flex: { flex: 1, gap: 2 },
  pressed: { opacity: 0.6 },
  danger: { color: colors.danger },
  identity: { alignItems: 'center', gap: spacing.xs, paddingTop: spacing.lg, paddingBottom: spacing.xl },
  avatar: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.indigoSoft, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.indigoLine },
  avatarText: { color: colors.indigoBright },
  nameRow: { minHeight: 44, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm },
  name: { flexShrink: 1 },
  phoneRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radii.pill, backgroundColor: colors.mint },
  badgeText: { color: colors.primaryPressed },
  segment: { flexDirection: 'row', backgroundColor: colors.chipMuted, borderRadius: radii.pill, padding: 4, marginBottom: spacing.lg },
  segmentItem: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
  segmentActive: { backgroundColor: colors.surface, ...shadows.card },
  segmentActiveText: { color: colors.indigo },
});
