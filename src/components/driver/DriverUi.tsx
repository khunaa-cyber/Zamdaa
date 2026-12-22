import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Redirect } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { ErrorState, LoadingState } from '@/components/ui/StateView';
import { useAuthStore } from '@/features/auth/store';
import { subscribeToBookings } from '@/features/database/realtime';
import { refreshDriverData } from '@/features/driver/actions';
import { driverStartGeo } from '@/features/driver/fixtures';
import { useDriverStore } from '@/features/driver/store';
import { useDriverAccess } from '@/features/driver/use-driver-access';
import { useDeviceLocation } from '@/features/maps/device-location';
import type { GeoPoint } from '@/features/maps/types';
import { colors, driverColors as c } from '@/theme/tokens';

/** Re-renders every `intervalMs`; drives countdowns and the waiting timer. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Fallback polling; new requests normally arrive at once through Realtime. */
const SYNC_INTERVAL_MS = 15_000;

/**
 * Follows the app-wide Supabase session (features/auth): a signed-in user's
 * driver screens read their own routes and bookings; demo mode keeps fixtures.
 */
export function useDriverSync(): void {
  const userId = useAuthStore((state) => (state.status === 'signedIn' ? state.session?.user.id ?? null : null));
  const source = useDriverStore((state) => state.source);
  useEffect(() => {
    const driver = useDriverStore.getState();
    if (userId && (driver.source !== 'supabase' || driver.driverId !== userId)) driver.connectRemote(userId);
    else if (!userId && driver.source === 'supabase') driver.reset();
  }, [userId]);
  useEffect(() => {
    if (source !== 'supabase') return undefined;
    void refreshDriverData();
    const id = setInterval(() => void refreshDriverData(), SYNC_INTERVAL_MS);
    const unsubscribe = subscribeToBookings(() => void refreshDriverData());
    return () => {
      clearInterval(id);
      unsubscribe();
    };
  }, [source]);
}

/** The phone's live GPS position; only a refused or missing fix falls back to the demo start. */
export function useDriverLocation(): GeoPoint {
  return useDeviceLocation().point ?? driverStartGeo;
}

/** Tells the driver when the map is showing the demo start instead of their phone's position. */
export function LocationNotice() {
  const { status, retry } = useDeviceLocation();
  if (status !== 'denied' && status !== 'unavailable') return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Байршил асаах" onPress={retry} style={styles.locationNotice}>
      <AppIcon name="locate" size={18} color={c.text} />
      <View style={styles.grow}>
        <Text style={styles.locationTitle}>{status === 'denied' ? 'Байршил ашиглах зөвшөөрөл алга' : 'Байршил тогтоогдсонгүй'}</Text>
        <Text style={styles.small}>Одоогоор жишээ байршил харуулж байна. Дарж байршлаа асаана уу.</Text>
      </View>
    </Pressable>
  );
}

function SyncBanner() {
  const source = useDriverStore((state) => state.source);
  const syncing = useDriverStore((state) => state.syncing);
  const syncError = useDriverStore((state) => state.syncError);
  if (source !== 'supabase') return null;
  if (syncError) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Дахин синк хийх" onPress={() => void refreshDriverData()} style={[styles.sync, styles.syncError]}>
        <Text style={styles.syncErrorText} numberOfLines={2}>{syncError} · дахин оролдох</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.sync}>
      <View style={[styles.syncDot, syncing && styles.syncDotBusy]} />
      <Text style={styles.syncText}>{syncing ? 'Шинэчилж байна…' : 'Холбогдсон'}</Text>
    </View>
  );
}

type DriverScreenProps = { children: ReactNode; top?: ReactNode; footer?: ReactNode };

/**
 * Page shell for driver screens. Only a user with a driver profile gets in:
 * anyone else is sent to registration, and a signed-in user never sees the demo fixtures.
 */
export function DriverScreen(props: DriverScreenProps) {
  const access = useDriverAccess();
  const source = useDriverStore((state) => state.source);
  if (access.status === 'none') return <Redirect href="/driver/onboarding" />;
  if (access.status === 'error') {
    return (
      <SafeAreaView style={[styles.page, styles.gate]}>
        <ErrorState title="Жолоочийн мэдээлэл уншиж чадсангүй" description={access.errorMessage ?? ''} actionLabel="Дахин оролдох" onAction={access.retry} />
      </SafeAreaView>
    );
  }
  if (access.status === 'loading') {
    return <SafeAreaView style={[styles.page, styles.gate]}><LoadingState label="Жолоочийн бүртгэл шалгаж байна…" /></SafeAreaView>;
  }
  return <DriverScreenBody {...props} hideUntilRemote={access.mode === 'account' && source !== 'supabase'} />;
}

function DriverScreenBody({ children, top, footer, hideUntilRemote }: DriverScreenProps & { hideUntilRemote: boolean }) {
  useDriverSync();
  const insets = useSafeAreaInsets();
  if (hideUntilRemote) {
    // The store still holds demo fixtures until useDriverSync switches it to this account.
    return <SafeAreaView style={[styles.page, styles.gate]}><LoadingState label="Таны маршрутуудыг уншиж байна…" /></SafeAreaView>;
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.page}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
        {top}
        <SyncBanner />
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scroll, !footer && { paddingBottom: 28 + insets.bottom }]}>
          <View style={styles.column}>{children}</View>
        </ScrollView>
        {footer ? <View style={[styles.footer, { paddingBottom: 10 + insets.bottom }]}><View style={styles.column}>{footer}</View></View> : null}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

/** "‹  Хурдан санал  Цуцлах" header. */
export function TopBar({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <View style={styles.topBar}>
      <View style={styles.topSide}>
        {onBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Буцах" onPress={onBack} style={styles.iconButton}>
            <AppIcon name="back" size={22} color={c.text} />
          </Pressable>
        ) : null}
      </View>
      <Text accessibilityRole="header" style={styles.topTitle}>{title}</Text>
      <View style={[styles.topSide, styles.topRight]}>{right}</View>
    </View>
  );
}

export function LimeButton({ title, onPress, disabled, loading, icon, tone = 'lime', accessibilityLabel, style }: { title: string; onPress: () => void; disabled?: boolean; loading?: boolean; icon?: IconName; tone?: 'lime' | 'ink' | 'outline' | 'danger'; accessibilityLabel?: string; style?: StyleProp<ViewStyle> }) {
  const off = disabled || loading;
  const greyed = disabled && !loading;
  const inverse = !greyed && (tone === 'ink' || tone === 'danger');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [styles.button, styles[`button_${tone}`], pressed && styles.pressed, greyed && styles.disabled, style]}>
      {loading ? <ActivityIndicator color={inverse ? c.sheet : c.ink} /> : (
        <View style={styles.buttonContent}>
          {icon ? <AppIcon name={icon} color={greyed ? colors.disabledText : inverse ? c.sheet : c.ink} /> : null}
          <Text style={[styles.buttonText, inverse && styles.buttonTextInverse, greyed && styles.disabledText]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Card({ children, tone = 'surface', style }: { children: ReactNode; tone?: 'surface' | 'lime' | 'lavender' | 'amber' | 'success' | 'muted' | 'ink'; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, styles[`card_${tone}`], style]}>{children}</View>;
}

export function Row({ label, value, strong, valueTone }: { label: string; value: string; strong?: boolean; valueTone?: 'indigo' | 'success' }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, strong && styles.rowStrong, valueTone === 'indigo' && styles.indigoText, valueTone === 'success' && styles.successText]}>{value}</Text>
    </View>
  );
}

/** Rounded option chip; selected = indigo (as in the reference "5 мин"). */
export function Chip({ label, selected, onPress, accessibilityLabel, role = 'radio', grow }: { label: string; selected: boolean; onPress: () => void; accessibilityLabel?: string; role?: 'checkbox' | 'radio' | 'button'; grow?: boolean }) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'button' ? undefined : { checked: selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={[styles.chip, grow && styles.grow, selected && styles.chipActive]}>
      <Text style={[styles.chipText, selected && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function Tag({ label, tone = 'muted' }: { label: string; tone?: 'muted' | 'amber' | 'success' | 'indigo' | 'lime' }) {
  return <View style={[styles.tag, styles[`tag_${tone}`]]}><Text style={[styles.tagText, styles[`tagText_${tone}`]]}>{label}</Text></View>;
}

/** A large, one-tap switch row (driving-safe target size). */
export function ToggleRow({ title, description, value, onChange }: { title: string; description?: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} accessibilityLabel={title} onPress={() => onChange(!value)} style={styles.toggleRow}>
      <View style={styles.grow}>
        <Text style={styles.toggleTitle}>{title}</Text>
        {description ? <Text style={styles.small}>{description}</Text> : null}
      </View>
      <View style={[styles.track, value && styles.trackOn]}><View style={[styles.thumb, value && styles.thumbOn]} /></View>
    </Pressable>
  );
}

export function Meter({ percent }: { percent: number }) {
  return <View style={styles.meter}><View style={[styles.meterFill, { width: `${Math.max(0, Math.min(100, percent))}%` }]} /></View>;
}

export function SectionTitle({ children, action }: { children: string; action?: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionText}>{children}</Text>
      {action}
    </View>
  );
}

/** Bottom sheet that overlaps the map above it. */
export function Sheet({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.sheet, style]}>
      <View style={styles.handle} />
      {children}
    </View>
  );
}

export type StepState = 'done' | 'current' | 'todo';
/** Horizontal status stepper (Нээлттэй — Дүүрсэн — Аялж байна — Хүргэж байна — Дууссан). */
export function Stepper({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <View accessibilityLabel={`Төлөв: ${steps[current]}`} style={styles.stepper}>
      {steps.map((step, index) => {
        const state: StepState = index < current ? 'done' : index === current ? 'current' : 'todo';
        return (
          <View key={step} style={styles.step}>
            <View style={[styles.stepDot, state !== 'todo' && styles.stepDotOn]}>
              {state === 'done' ? <AppIcon name="check" size={14} color={c.sheet} /> : <View style={state === 'current' ? styles.stepInner : styles.stepIdle} />}
            </View>
            <Text numberOfLines={2} style={[styles.stepLabel, state === 'current' && styles.stepLabelCurrent]}>{step}</Text>
          </View>
        );
      })}
    </View>
  );
}

export const driverText = StyleSheet.create({
  h1: { fontSize: 26, lineHeight: 31, fontWeight: '900', color: c.text },
  h2: { fontSize: 19, lineHeight: 24, fontWeight: '900', color: c.text },
  h3: { fontSize: 16, lineHeight: 21, fontWeight: '800', color: c.text },
  body: { fontSize: 14, lineHeight: 19, color: c.text },
  small: { fontSize: 12, lineHeight: 16, color: c.muted },
  price: { fontSize: 17, fontWeight: '800', color: c.text },
  priceBig: { fontSize: 24, fontWeight: '900', color: c.indigoBright },
  bold: { fontWeight: '800' },
});

const styles = StyleSheet.create({
  sync: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 5, backgroundColor: c.successSoft, width: '100%', maxWidth: 560, alignSelf: 'center' },
  syncError: { backgroundColor: c.amberSoft, minHeight: 36 },
  gate: { justifyContent: 'center', padding: 20 },
  syncDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.success },
  syncDotBusy: { backgroundColor: c.amber },
  syncText: { fontSize: 11, fontWeight: '700', color: c.success },
  syncErrorText: { fontSize: 11, fontWeight: '700', color: c.amber },
  page: { flex: 1, backgroundColor: c.page },
  safe: { flex: 1 },
  scroll: { paddingBottom: 28 },
  column: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  footer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, backgroundColor: c.sheet },
  topBar: { flexDirection: 'row', alignItems: 'center', height: 52, paddingHorizontal: 8, backgroundColor: c.sheet, width: '100%', maxWidth: 560, alignSelf: 'center' },
  topSide: { width: 92, flexDirection: 'row' },
  topRight: { justifyContent: 'flex-end' },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800', color: c.text },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  buttonContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  button: { minHeight: 56, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  button_lime: { backgroundColor: c.lime },
  button_ink: { backgroundColor: c.ink },
  button_outline: { backgroundColor: c.card, borderWidth: 1, borderColor: c.line },
  button_danger: { backgroundColor: c.danger },
  buttonText: { fontSize: 16, fontWeight: '800', color: c.ink },
  buttonTextInverse: { color: '#FFFFFF' },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  disabled: { backgroundColor: colors.disabled, borderColor: colors.disabled },
  disabledText: { color: colors.disabledText },
  card: { borderRadius: 18, padding: 14, gap: 8, marginBottom: 10, borderWidth: 1, borderColor: c.line },
  card_surface: { backgroundColor: c.card },
  card_lime: { backgroundColor: c.limeSoft, borderColor: c.limeBorder },
  card_lavender: { backgroundColor: c.indigoSoft, borderColor: c.indigoSoft },
  card_amber: { backgroundColor: c.amberSoft, borderColor: c.amberSoft },
  card_success: { backgroundColor: c.successSoft, borderColor: '#9FD7B3', borderWidth: 1.5 },
  card_muted: { backgroundColor: c.cardMuted, borderColor: c.cardMuted },
  card_ink: { backgroundColor: c.ink, borderColor: c.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowLabel: { flex: 1, fontSize: 13, color: c.muted },
  rowValue: { fontSize: 14, fontWeight: '800', color: c.text },
  rowStrong: { fontSize: 18, fontWeight: '900' },
  indigoText: { color: c.indigo },
  successText: { color: c.success },
  chip: { minHeight: 46, minWidth: 64, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 999, backgroundColor: c.card, borderWidth: 1, borderColor: c.line },
  chipActive: { backgroundColor: c.indigo, borderColor: c.indigo, shadowColor: c.indigo, shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  chipText: { fontSize: 14, fontWeight: '700', color: c.text },
  chipTextActive: { color: '#FFFFFF', fontWeight: '800' },
  grow: { flex: 1 },
  tag: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  tag_muted: { backgroundColor: c.cardMuted },
  tag_amber: { backgroundColor: c.amberSoft },
  tag_success: { backgroundColor: c.successSoft },
  tag_indigo: { backgroundColor: c.indigoSoft },
  tag_lime: { backgroundColor: c.lime },
  tagText: { fontSize: 12, fontWeight: '800' },
  tagText_muted: { color: c.text },
  tagText_amber: { color: c.amber },
  tagText_success: { color: c.success },
  tagText_indigo: { color: c.indigo },
  tagText_lime: { color: c.ink },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  toggleTitle: { fontSize: 15, fontWeight: '700', color: c.text },
  small: { fontSize: 12, lineHeight: 16, color: c.muted },
  track: { width: 52, height: 30, borderRadius: 15, padding: 3, backgroundColor: c.line },
  trackOn: { backgroundColor: c.indigo },
  thumb: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF' },
  thumbOn: { transform: [{ translateX: 22 }] },
  meter: { height: 10, borderRadius: 5, backgroundColor: c.line, overflow: 'hidden' },
  meterFill: { height: 10, borderRadius: 5, backgroundColor: c.lime },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, marginBottom: 8 },
  sectionText: { fontSize: 15, fontWeight: '800', color: c.text },
  sheet: { marginTop: -26, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.sheet, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, minHeight: 200 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.handle, marginBottom: 12 },
  stepper: { flexDirection: 'row', paddingVertical: 8 },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  stepDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.indigoSoft },
  stepDotOn: { backgroundColor: c.indigo },
  stepInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.sheet },
  stepIdle: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.muted },
  stepLabel: { fontSize: 11, textAlign: 'center', color: c.muted, fontWeight: '600' },
  stepLabelCurrent: { color: c.text, fontWeight: '900' },
  locationNotice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: '#FFF3CE', borderWidth: 1, borderColor: '#F1D58A' },
  locationTitle: { fontSize: 14, fontWeight: '800', color: c.text },
});
