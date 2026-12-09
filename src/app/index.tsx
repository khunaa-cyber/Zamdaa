import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoogleRouteMap, type MapMarkerSpec } from '@/components/maps/GoogleRouteMap';
import { CircleButton, Logo, Sheet } from '@/components/passenger/PassengerUI';
import { AppText } from '@/components/ui/AppText';
import { BottomNav } from '@/components/ui/BottomNav';
import { demoPassenger } from '@/features/demo/fixtures';
import { useDemoStore } from '@/features/demo/store';
import { demoCurrentPlace, recentPlace } from '@/features/passenger/fixtures';
import { showNotice } from '@/features/ui/dialogs';
import { colors, radii, spacing } from '@/theme/tokens';

type ModeCard = {
  key: 'taxi' | 'shared' | 'hitch';
  glyph: string;
  title: string;
  subtitle: string;
  cta: string;
  iconBackground: string;
  ctaColor: string;
  href: '/passenger/destination' | '/passenger/shared' | '/passenger/hitch';
};

const modes: readonly ModeCard[] = [
  { key: 'taxi', glyph: '🚕', title: 'Такси', subtitle: 'Ганцаараа', cta: 'Хайх →', iconBackground: colors.indigoSoft, ctaColor: colors.indigo, href: '/passenger/destination' },
  { key: 'shared', glyph: '🚌', title: 'Хамтдаа', subtitle: '₮1,000-аас', cta: '-50% хямд', iconBackground: colors.mint, ctaColor: colors.primary, href: '/passenger/shared' },
  { key: 'hitch', glyph: '⚡', title: 'Дайгдах', subtitle: 'Хүлээгдэж буй', cta: 'Дайгдах', iconBackground: colors.accentSoft, ctaColor: colors.accent, href: '/passenger/hitch' },
];

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const pickupPlace = useDemoStore((state) => state.pickupPlace);
  const setRoute = useDemoStore((state) => state.setRoute);
  const departureTime = useDemoStore((state) => state.departureTime);
  const here = pickupPlace ?? demoCurrentPlace;

  const markers = useMemo<MapMarkerSpec[]>(
    () => [{ id: 'me', coordinate: here.location, title: 'Та энд байна', color: colors.indigo, glyph: '●' }],
    [here.location],
  );

  function openRecent() {
    setRoute(here.name, recentPlace.name, departureTime, here, recentPlace, null);
    router.push('/passenger/destination');
  }

  return (
    <View style={styles.page}>
      <View style={styles.mapArea}>
        <GoogleRouteMap fill markers={markers} />
        <View pointerEvents="box-none" style={[styles.header, { top: insets.top + spacing.sm }]}>
          <Logo />
          <View style={styles.headerActions}>
            <CircleButton glyph="🔔" label="Мэдэгдэл" onPress={() => void showNotice('Мэдэгдэл', 'Шинэ мэдэгдэл алга.')} />
            <CircleButton glyph="👤" label="Профайл" onPress={() => router.push('/profile')} />
          </View>
        </View>
      </View>

      <Sheet style={styles.sheet}>
        <Pressable accessibilityRole="button" style={styles.ad} onPress={() => void showNotice('Рекламын орон зай', 'Демо горим · Бодит гэрээ байгуулахгүй.')}>
          <AppText size={15}>📣</AppText>
          <AppText size={13} tone="secondary" style={styles.grow}>Таны рекламны орон зай</AppText>
          <AppText size={13} weight="800" style={styles.link}>Холбоо барих</AppText>
        </Pressable>

        <AppText size={14} tone="secondary" style={styles.center}>Сайн байна уу, {demoPassenger.name}! Та хаашаа явах вэ?</AppText>

        <View style={styles.modes}>
          {modes.map((mode) => (
            <Pressable
              key={mode.key}
              accessibilityRole="button"
              accessibilityLabel={`${mode.title}, ${mode.subtitle}`}
              onPress={() => router.push(mode.href)}
              style={({ pressed }) => [styles.modeCard, pressed && styles.pressed]}>
              <View style={[styles.modeIcon, { backgroundColor: mode.iconBackground }]}>
                <AppText size={18}>{mode.glyph}</AppText>
              </View>
              <AppText size={16} weight="800">{mode.title}</AppText>
              <AppText size={12} tone="secondary">{mode.subtitle}</AppText>
              <AppText size={12} weight="800" style={{ color: mode.ctaColor }}>{mode.cta}</AppText>
            </Pressable>
          ))}
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel={`Сүүлд явсан: ${recentPlace.name}`} onPress={openRecent} style={({ pressed }) => [styles.recent, pressed && styles.pressed]}>
          <AppText size={12} tone="secondary">◷ Сүүлд явсан</AppText>
          <View style={styles.recentRow}>
            <AppText size={16} style={styles.link}>📍</AppText>
            <AppText size={16} weight="800">{recentPlace.name}</AppText>
          </View>
        </Pressable>
      </Sheet>
      <BottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  mapArea: { flex: 1 },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.78 },
  link: { color: colors.indigo },

  header: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerActions: { flexDirection: 'row', gap: spacing.sm },

  sheet: { paddingBottom: spacing.md },
  ad: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border },

  modes: { flexDirection: 'row', gap: spacing.sm },
  modeCard: { flex: 1, gap: 3, padding: spacing.md, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border },
  modeIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },

  recent: { gap: 6, padding: spacing.md, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
