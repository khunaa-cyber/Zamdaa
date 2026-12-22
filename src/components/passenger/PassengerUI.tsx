import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { walkingMinutes } from '@/features/passenger/selectors';
import { formatMnt } from '@/features/ui/format';
import { colors, radii, shadows, spacing } from '@/theme/tokens';

export function Logo() {
  return <AppText size={24} weight="900" style={styles.logo}>Замдаа</AppText>;
}

type TopBarProps = { title: string; left?: 'back' | 'home'; right?: ReactNode; softBack?: boolean };

/** Centered title bar used by the passenger flow (back / home). */
export function TopBar({ title, left = 'back', right, softBack = false }: TopBarProps) {
  const insets = useSafeAreaInsets();

  function onLeft() {
    if (left === 'back' && router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <View style={[styles.topBar, { paddingTop: insets.top + spacing.xs }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={left === 'home' ? 'Нүүр' : 'Буцах'} hitSlop={12} onPress={onLeft} style={[styles.topSide, styles.topLeft, softBack && styles.softBack]}>
        <AppIcon name={left === 'home' ? 'home' : 'back'} size={22} />
      </Pressable>
      <AppText size={17} weight="800" numberOfLines={1} style={styles.topTitle}>{title}</AppText>
      <View style={[styles.topSide, styles.topRight]}>{right}</View>
    </View>
  );
}

export function CircleButton({ icon, label, badge = 0, onPress }: { icon: IconName; label: string; badge?: number; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.circle, pressed && styles.pressed]}>
      <AppIcon name={icon} />
      {badge > 0 ? <View style={styles.badge}><AppText size={11} weight="800" style={styles.badgeText}>{badge > 9 ? '9+' : badge}</AppText></View> : null}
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

type LimeButtonProps = { title: string; icon?: IconName; disabled?: boolean; onPress: () => void; style?: StyleProp<ViewStyle> };

export function LimeButton({ title, icon, disabled, onPress, style }: LimeButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.lime, pressed && styles.pressed, disabled && styles.disabled, style]}>
      {icon ? <AppIcon name={icon} color={disabled ? colors.disabledText : colors.textPrimary} /> : null}
      <AppText size={16} weight="800" style={disabled && styles.disabledText}>{title}</AppText>
    </Pressable>
  );
}

export function PillButton({ title, icon, tone = 'default', onPress, style }: { title: string; icon?: IconName; tone?: 'default' | 'danger'; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const danger = tone === 'danger';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [styles.pill, !danger && styles.pillBorder, pressed && styles.pressed, style]}>
      {icon ? <AppIcon name={icon} size={16} color={danger ? colors.danger : colors.textPrimary} /> : null}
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
  green: { backgroundColor: colors.mint, color: colors.primaryPressed },
  indigo: { backgroundColor: colors.indigoSoft, color: colors.indigo },
  neutral: { backgroundColor: colors.transparent, color: colors.textSecondary },
} as const;

export function Tag({ label, icon, tone = 'neutral' }: { label: string; icon?: IconName; tone?: keyof typeof tagTones }) {
  const palette = tagTones[tone];
  return (
    <View style={[styles.tag, { backgroundColor: palette.backgroundColor }]}>
      {icon ? <AppIcon name={icon} size={14} color={palette.color} /> : null}
      <AppText size={12} weight="600" style={{ color: palette.color }}>{label}</AppText>
    </View>
  );
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <AppText size={size * 0.42} weight="800" style={styles.indigoText}>
        {name.trim().charAt(0).toUpperCase() || '?'}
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
  driverName: string;
  rating: number;
  vehicle: string;
  detourKm?: number;
};

/** Offer row from the "Дайгдах" and "Тохирох жолооч" screens. */
export function OfferCard({ offer, selected = false, onPress }: { offer: OfferCardData; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${offer.destination}, ${formatMnt(offer.priceMnt)}, ${offer.driverName}`}
      onPress={onPress}
      style={({ pressed }) => [styles.offer, selected && styles.offerSelected, pressed && styles.pressed]}>
      <View style={styles.offerHead}>
        <AppText size={19} weight="800" numberOfLines={1} style={styles.grow}>{offer.destination}</AppText>
        <AppText size={19} weight="900" style={styles.priceText}>{formatMnt(offer.priceMnt)}</AppText>
        <AppText size={12} tone="secondary">/суудал</AppText>
      </View>

      <View style={styles.tagRow}>
        {offer.departsInMin != null ? <Tag tone="green" icon="clock" label={`${offer.departsInMin} мин`} /> : null}
        {offer.walkMeters != null ? <Tag icon="walk" label={`${offer.walkMeters} м · ${walkingMinutes(offer.walkMeters)} мин алхах`} /> : null}
      </View>
      <View style={styles.tagRow}>
        <Tag tone="indigo" icon="person" label={`${offer.seatsLeft} сул`} />
        {offer.detourKm != null ? <Tag icon="swap" label={`+${offer.detourKm.toFixed(1)} км тойруу`} /> : null}
      </View>

      <View style={styles.divider} />

      <View style={styles.offerDriver}>
        <AppText size={14} weight="600" numberOfLines={1}>{offer.driverName}</AppText>
        <AppIcon name="star" size={13} color={colors.accent} />
        <AppText size={13} weight="600">{offer.rating > 0 ? offer.rating.toFixed(1) : 'Шинэ'}</AppText>
        <AppText size={13} tone="secondary" numberOfLines={1} style={styles.grow}>{offer.vehicle ? `· ${offer.vehicle}` : ''}</AppText>
        <AppIcon name="forward" size={18} color={colors.textSecondary} />
      </View>
    </Pressable>
  );
}

export type RouteMatchCardData = {
  driverName: string;
  /** An admin checked this driver's documents. */
  verified: boolean;
  rating: number;
  vehicle: string;
  priceMnt: number;
  seatsLeft: number;
  /** Where the driver's route goes, for context. */
  routeLabel: string;
  walkToMeters: number;
  walkToMinutes: number;
  rideKm: number;
  rideMinutes: number;
  walkFromMeters: number;
  walkFromMinutes: number;
  carAtPickupMinutes: number;
  leaveInMinutes: number;
  arriveClock: string;
  /** The car comes to the passenger (a detour the driver allows), with the extra km. */
  pickupAtDoor?: { detourKm: number };
};

const meters = (value: number) => (value < 1000 ? `${Math.round(value / 10) * 10} м` : `${(value / 1000).toFixed(1)} км`);

function WalkLeg({ meters: distance, minutes, label }: { meters: number; minutes: number; label: string }) {
  // Under ~30 m the stop is at the door: no walk to speak of.
  const none = distance < 30;
  return (
    <View style={styles.leg}>
      <AppIcon name={none ? 'pin' : 'walk'} size={16} color={colors.textSecondary} />
      <AppText size={12} weight="700">{none ? 'Яг дэргэд' : meters(distance)}</AppText>
      <AppText size={11} tone="secondary">{none ? label : `${minutes} мин алхах`}</AppText>
    </View>
  );
}

/** One driver route the passenger can ride: walk to it, ride, walk off it. */
export function RouteMatchCard({ match, selected = false, onPress }: { match: RouteMatchCardData; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${match.driverName}: ${meters(match.walkToMeters)} алхаж суугаад ${match.rideKm.toFixed(1)} км явна, ${formatMnt(match.priceMnt)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.offer, selected && styles.offerSelected, pressed && styles.pressed]}>
      <View style={styles.offerHead}>
        <AppText size={17} weight="800" numberOfLines={1} style={styles.grow}>{match.driverName}</AppText>
        <AppText size={19} weight="900" style={styles.priceText}>{formatMnt(match.priceMnt)}</AppText>
        <AppText size={12} tone="secondary">/суудал</AppText>
      </View>
      <AppText size={12} tone="secondary" numberOfLines={1}>{match.routeLabel}</AppText>

      <View style={styles.journey}>
        <WalkLeg meters={match.walkToMeters} minutes={match.walkToMinutes} label="Суух цэг" />
        <AppIcon name="forward" size={14} color={colors.textSecondary} />
        <View style={[styles.leg, styles.rideLeg]}>
          <AppIcon name="car" size={16} color={colors.indigo} />
          <AppText size={12} weight="800" style={styles.indigoText}>{match.rideKm.toFixed(1)} км</AppText>
          <AppText size={11} style={styles.indigoText}>{match.rideMinutes} мин</AppText>
        </View>
        <AppIcon name="forward" size={14} color={colors.textSecondary} />
        <WalkLeg meters={match.walkFromMeters} minutes={match.walkFromMinutes} label="Очих газар" />
      </View>

      <View style={styles.tagRow}>
        {match.pickupAtDoor
          ? <Tag tone="green" icon="car" label={`Жолооч таныг авна · +${match.pickupAtDoor.detourKm.toFixed(1)} км`} />
          : <Tag tone="green" icon="clock" label={match.leaveInMinutes > 0 ? `${match.leaveInMinutes} мин-д алхаж гар` : 'Одоо алхаж гар'} />}
        <Tag icon="car" label={`Машин ${match.carAtPickupMinutes} мин-д ирнэ`} />
        <Tag tone="indigo" icon="person" label={`${match.seatsLeft} сул`} />
      </View>

      <View style={styles.divider} />

      <View style={styles.offerDriver}>
        <AppIcon name="star" size={13} color={colors.accent} />
        <AppText size={13} weight="600">{match.rating > 0 ? match.rating.toFixed(1) : 'Шинэ'}</AppText>
        <AppText size={12} weight="700" tone={match.verified ? 'primary' : 'secondary'}>{match.verified ? '· Баталгаажсан' : '· Шалгагдаагүй'}</AppText>
        <AppText size={13} tone="secondary" numberOfLines={1} style={styles.grow}>{match.vehicle ? `· ${match.vehicle}` : ''}</AppText>
        <AppText size={12} weight="700" tone="secondary">{match.arriveClock}-д хүрнэ</AppText>
      </View>
    </Pressable>
  );
}

/** 5-step ride tracker (Хайж байна → Хүрлээ). */
export function StatusStepper({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <View style={styles.stepper}>
      {steps.map((label, index) => {
        const done = index < current;
        const now = index === current;
        return (
          <View key={label} style={styles.step} accessibilityLabel={`${label}${now ? ' — одоо' : done ? ' — дууссан' : ''}`}>
            <View style={[styles.stepDot, done && styles.stepDone, now && styles.stepNow]}>
              {done ? <AppIcon name="check" size={14} color={colors.surface} /> : <View style={now ? styles.stepNowDot : styles.stepIdle} />}
            </View>
            <AppText size={11} weight={now ? '800' : '500'} tone={done ? 'primary' : 'secondary'} numberOfLines={2} style={[styles.center, now && styles.indigoText]}>{label}</AppText>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.78 },
  disabled: { backgroundColor: colors.disabled },
  disabledText: { color: colors.disabledText },
  indigoText: { color: colors.indigo },
  dangerText: { color: colors.danger },
  priceText: { color: colors.indigoBright },

  logo: { letterSpacing: -0.6 },

  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, backgroundColor: colors.surface },
  topSide: { width: 44, minHeight: 44, justifyContent: 'center' },
  topLeft: { alignItems: 'center' },
  softBack: { borderRadius: 22, backgroundColor: colors.indigoSoft },
  topRight: { alignItems: 'flex-end' },
  topTitle: { flex: 1, textAlign: 'center' },

  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.danger },
  badgeText: { color: colors.surface, lineHeight: 14 },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, ...shadows.card },

  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.md, marginTop: -radii.xl, ...shadows.card },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.handle },

  lime: { minHeight: 56, borderRadius: radii.pill, backgroundColor: colors.highlight, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.xl },
  pill: { minHeight: 46, borderRadius: radii.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.md },
  pillBorder: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },

  chip: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { borderColor: colors.indigo, backgroundColor: colors.indigoSoft },

  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: radii.pill, alignSelf: 'flex-start' },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },

  avatar: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.indigoSoft },

  offer: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1.5, borderColor: colors.border, padding: 14, gap: spacing.sm },
  offerSelected: { borderColor: colors.indigoBright, borderWidth: 2, padding: 13.5 },
  offerHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  divider: { height: 1, backgroundColor: colors.border },
  offerDriver: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  journey: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  leg: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 8, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
  rideLeg: { flex: 1.3, backgroundColor: colors.indigoSoft },

  stepper: { flexDirection: 'row', paddingHorizontal: spacing.xs, paddingBottom: spacing.md, backgroundColor: colors.surface },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  stepDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chipMuted },
  stepDone: { backgroundColor: colors.indigo },
  stepNow: { backgroundColor: colors.indigo },
  stepNowDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.surface },
  stepIdle: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.textSecondary },

});
