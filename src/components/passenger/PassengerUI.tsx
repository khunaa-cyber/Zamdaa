import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { formatMnt, walkingMinutes } from '@/features/passenger/selectors';
import { colors, radii, shadows, spacing } from '@/theme/tokens';

/* Text glyphs keep the bundle free of icon fonts (same approach as BottomNav). */

export function Logo() {
  return (
    <AppText size={22} weight="900" style={styles.logo}>
      steppe<AppText size={22} weight="900" style={styles.logoDot}>·</AppText>ride
    </AppText>
  );
}

type TopBarProps = { title: string; left?: 'back' | 'home'; right?: ReactNode };

/** Centered title bar used by the passenger flow (‹ back / ⌂ home). */
export function TopBar({ title, left = 'back', right }: TopBarProps) {
  const insets = useSafeAreaInsets();

  function onLeft() {
    if (left === 'back' && router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <View style={[styles.topBar, { paddingTop: insets.top + spacing.xs }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={left === 'home' ? 'Нүүр' : 'Буцах'} hitSlop={12} onPress={onLeft} style={styles.topSide}>
        <AppText size={left === 'home' ? 22 : 28} weight="700">{left === 'home' ? '⌂' : '‹'}</AppText>
      </Pressable>
      <AppText size={17} weight="800" numberOfLines={1} style={styles.topTitle}>{title}</AppText>
      <View style={[styles.topSide, styles.topRight]}>{right}</View>
    </View>
  );
}

export function CircleButton({ glyph, label, onPress }: { glyph: string; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.circle, pressed && styles.pressed]}>
      <AppText size={18}>{glyph}</AppText>
    </Pressable>
  );
}

/** White rounded sheet that sits under a map. */
export function Sheet({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }, style]}>
      <View style={styles.handle} />
      {children}
    </View>
  );
}

type LimeButtonProps = { title: string; glyph?: string; disabled?: boolean; onPress: () => void; style?: StyleProp<ViewStyle> };

export function LimeButton({ title, glyph, disabled, onPress, style }: LimeButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.lime, pressed && styles.pressed, disabled && styles.disabled, style]}>
      {glyph ? <AppText size={16} weight="900">{glyph}</AppText> : null}
      <AppText size={16} weight="800">{title}</AppText>
    </Pressable>
  );
}

export function PillButton({ title, glyph, tone = 'default', onPress, style }: { title: string; glyph?: string; tone?: 'default' | 'danger'; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const danger = tone === 'danger';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [styles.pill, !danger && styles.pillBorder, pressed && styles.pressed, style]}>
      {glyph ? <AppText size={14} weight="800" style={danger && styles.dangerText}>{glyph}</AppText> : null}
      <AppText size={14} weight="700" style={danger && styles.dangerText}>{title}</AppText>
    </Pressable>
  );
}

export function Chip({ label, glyph, active = false, onPress }: { label: string; glyph?: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}>
      {glyph ? <AppText size={13} weight="800" style={active && styles.indigoText}>{glyph}</AppText> : null}
      <AppText size={13} weight={active ? '800' : '600'} style={active && styles.indigoText}>{label}</AppText>
    </Pressable>
  );
}

const tagTones = {
  green: { backgroundColor: colors.mint, color: colors.primary },
  indigo: { backgroundColor: colors.indigoSoft, color: colors.indigo },
  neutral: { backgroundColor: colors.chipMuted, color: colors.textPrimary },
} as const;

export function Tag({ label, glyph, tone = 'neutral' }: { label: string; glyph?: string; tone?: keyof typeof tagTones }) {
  const palette = tagTones[tone];
  return (
    <View style={[styles.tag, { backgroundColor: palette.backgroundColor }]}>
      {glyph ? <AppText size={12} weight="700" style={{ color: palette.color }}>{glyph}</AppText> : null}
      <AppText size={12} weight="600" style={{ color: palette.color }}>{label}</AppText>
    </View>
  );
}

export function SeatsTag({ left, total }: { left: number; total: number }) {
  const taken = Math.max(0, total - left);
  return (
    <View style={[styles.tag, { backgroundColor: colors.indigoSoft }]}>
      <View style={styles.seats}>
        {Array.from({ length: Math.max(total, left) }, (_, index) => (
          <View key={index} style={[styles.seat, index < taken ? styles.seatTaken : styles.seatFree]} />
        ))}
      </View>
      <AppText size={12} weight="600" style={styles.indigoText}>{left} сул</AppText>
    </View>
  );
}

export function Avatar({ name, size = 44, muted = false }: { name: string; size?: number; muted?: boolean }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }, muted && styles.avatarMuted]}>
      <AppText size={size * 0.42} weight="800" style={muted ? undefined : styles.indigoText}>
        {muted ? '●' : name.trim().charAt(0).toUpperCase() || '?'}
      </AppText>
    </View>
  );
}

export type OfferCardData = {
  destination: string;
  priceMnt: number;
  departsInMin?: number;
  walkMeters?: number;
  seatsLeft: number;
  seatsTotal: number;
  driverName: string;
  rating: number;
  vehicle: string;
  verified: boolean;
};

/** Offer row from the "Дайгдах" and "Тохирох жолоочид" screens. */
export function OfferCard({ offer, selected = false, onPress }: { offer: OfferCardData; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${offer.destination}, ${formatMnt(offer.priceMnt)}, ${offer.driverName}`}
      onPress={onPress}
      style={({ pressed }) => [styles.offer, selected && styles.offerSelected, pressed && styles.pressed]}>
      <View style={styles.offerHead}>
        <AppText size={18} weight="800">→</AppText>
        <AppText size={19} weight="800" numberOfLines={1} style={styles.grow}>{offer.destination}</AppText>
        <AppText size={19} weight="900" style={styles.indigoText}>{formatMnt(offer.priceMnt)}</AppText>
        <AppText size={12} tone="secondary">/суудал</AppText>
      </View>

      <View style={styles.tagRow}>
        {offer.departsInMin != null ? <Tag tone="green" glyph="◷" label={`${offer.departsInMin} мин`} /> : null}
        {offer.walkMeters != null ? <Tag glyph="🚶" label={`${offer.walkMeters} м · ${walkingMinutes(offer.walkMeters)} мин алхах`} /> : null}
      </View>
      <View style={styles.tagRow}>
        <SeatsTag left={offer.seatsLeft} total={offer.seatsTotal} />
      </View>

      <View style={styles.divider} />

      <View style={styles.offerDriver}>
        <Avatar name={offer.driverName} size={30} muted />
        <AppText size={14} weight="600" numberOfLines={1}>{offer.driverName}</AppText>
        {offer.verified ? <AppText size={12} weight="900" style={styles.indigoText}>✓</AppText> : null}
        <AppText size={13} weight="700" style={styles.star}>★</AppText>
        <AppText size={13} weight="600">{offer.rating.toFixed(1)}</AppText>
        <AppText size={13} tone="secondary" numberOfLines={1} style={styles.grow}>· {offer.vehicle}</AppText>
        <AppText size={18} tone="secondary">›</AppText>
      </View>
    </Pressable>
  );
}

/** 5-step ride tracker (Хайж байна → Хүрлээ). */
export function StatusStepper({ steps, current }: { steps: readonly string[]; current: number }) {
  const fill = steps.length > 1 ? Math.min(current, steps.length - 1) / (steps.length - 1) : 0;
  return (
    <View style={styles.stepper}>
      <View style={styles.track}>
        <View style={[styles.trackFill, { width: `${fill * 100}%` }]} />
      </View>
      {steps.map((label, index) => {
        const done = index < current;
        const now = index === current;
        return (
          <View key={label} style={styles.step} accessibilityLabel={`${label}${now ? ' — одоо' : done ? ' — дууссан' : ''}`}>
            <View style={[styles.stepDot, done && styles.stepDone, now && styles.stepNow]}>
              {done ? <AppText size={12} weight="900" tone="inverse">✓</AppText> : <View style={now ? styles.stepNowBar : styles.stepIdle} />}
            </View>
            <AppText size={11} weight={now ? '800' : '500'} tone={done || now ? 'primary' : 'secondary'} numberOfLines={2} style={styles.center}>{label}</AppText>
          </View>
        );
      })}
    </View>
  );
}

/** Dark pill with lime text, as on the marketing screenshots. */
export function InkBadge({ label, style }: { label: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[styles.ink, style]}>
      <AppText size={13} weight="800" style={styles.inkText}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.5 },
  indigoText: { color: colors.indigo },
  dangerText: { color: colors.danger },
  star: { color: colors.accent },

  logo: { letterSpacing: -0.6 },
  logoDot: { color: colors.primary },

  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, backgroundColor: colors.surface },
  topSide: { width: 44, minHeight: 44, justifyContent: 'center' },
  topRight: { alignItems: 'flex-end' },
  topTitle: { flex: 1, textAlign: 'center' },

  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, ...shadows.card },

  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.md, marginTop: -radii.xl, ...shadows.card },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },

  lime: { minHeight: 56, borderRadius: radii.pill, backgroundColor: colors.highlight, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.xl },
  pill: { minHeight: 46, borderRadius: radii.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.md },
  pillBorder: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },

  chip: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { borderColor: colors.indigo, backgroundColor: colors.indigoSoft },

  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: radii.pill, alignSelf: 'flex-start' },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  seats: { flexDirection: 'row', gap: 2 },
  seat: { width: 8, height: 10, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  seatTaken: { backgroundColor: colors.indigoLine },
  seatFree: { backgroundColor: colors.indigo },

  avatar: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.indigoSoft },
  avatarMuted: { backgroundColor: colors.chipMuted },

  offer: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1.5, borderColor: colors.border, padding: 14, gap: spacing.sm },
  offerSelected: { borderColor: colors.indigo, backgroundColor: colors.indigoTint },
  offerHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  divider: { height: 1, backgroundColor: colors.border },
  offerDriver: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  stepper: { flexDirection: 'row', paddingHorizontal: spacing.xs, paddingBottom: spacing.md, backgroundColor: colors.surface },
  track: { position: 'absolute', top: 14, left: '10%', right: '10%', height: 3, borderRadius: 2, backgroundColor: colors.border },
  trackFill: { height: 3, borderRadius: 2, backgroundColor: colors.indigo },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  stepDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.surface, backgroundColor: colors.chipMuted },
  stepDone: { backgroundColor: colors.indigo },
  stepNow: { backgroundColor: colors.indigoSoft, borderColor: colors.indigo, transform: [{ scale: 1.12 }] },
  stepNowBar: { width: 12, height: 3, borderRadius: 2, backgroundColor: colors.indigo },
  stepIdle: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.indigoLine },

  ink: { alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 9, borderRadius: radii.pill, backgroundColor: colors.ink },
  inkText: { color: colors.highlight },
});
