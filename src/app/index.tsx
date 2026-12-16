import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoogleRouteMap, type MapMarkerSpec } from '@/components/maps/GoogleRouteMap';
import { CircleButton, LimeButton, Logo, Sheet } from '@/components/passenger/PassengerUI';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { useDemoStore } from '@/features/demo/store';
import { isSupabaseConfigured } from '@/features/database/supabase';
import { getCurrentPlace } from '@/features/maps/google-maps-service';
import { useNotifications } from '@/features/notifications/use-notifications';
import { demoCurrentPlace } from '@/features/passenger/fixtures';
import { useActiveBooking } from '@/features/passenger/use-booking';
import { colors, radii, spacing } from '@/theme/tokens';

function openSearch(field: 'pickup' | 'destination') {
  router.push({ pathname: '/passenger/destination', params: { field } });
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const pickupPlace = useDemoStore((state) => state.pickupPlace);
  const destinationPlace = useDemoStore((state) => state.destinationPlace);
  const setPickupPlace = useDemoStore((state) => state.setPickupPlace);
  const activeBooking = useActiveBooking().data;
  const unread = useNotifications().data?.filter((item) => !item.read).length ?? 0;
  const [locationFailed, setLocationFailed] = useState(false);
  // The demo position is only a map centre here; a real booking needs the passenger's own point.
  // The phone's own position is the pickup in every mode; the demo place only stands in when it is refused.
  const here = pickupPlace ?? demoCurrentPlace;
  const pickupName = pickupPlace ? here.name : locationFailed ? (isSupabaseConfigured ? 'Авах цэгээ сонгоно уу' : here.name) : 'Байршил тогтоож байна…';

  useEffect(() => {
    if (pickupPlace) return undefined;
    let active = true;
    getCurrentPlace()
      .then((place) => { if (active) setPickupPlace(place); })
      .catch(() => { if (active) setLocationFailed(true); });
    return () => { active = false; };
  }, [pickupPlace, setPickupPlace]);

  const markers = useMemo<MapMarkerSpec[]>(
    () => [{ id: 'me', coordinate: here.location, title: pickupPlace || (locationFailed && !isSupabaseConfigured) ? 'Авах цэг' : 'Улаанбаатар', color: colors.indigo, variant: 'dot' }],
    [here.location, pickupPlace, locationFailed],
  );

  return (
    <View style={styles.page}>
      <View style={styles.mapArea}>
        <GoogleRouteMap fill markers={markers} />
        <View pointerEvents="box-none" style={[styles.header, { top: insets.top + spacing.sm }]}>
          <Logo />
          <View style={styles.headerActions}>
            <CircleButton icon="bell" label={unread ? `Мэдэгдэл, ${unread} шинэ` : 'Мэдэгдэл'} badge={unread} onPress={() => router.push('/notifications')} />
            <CircleButton icon="person" label="Профайл" onPress={() => router.push('/profile')} />
          </View>
        </View>
      </View>

      <Sheet>
        <AppText accessibilityRole="header" size={19} weight="800" style={styles.center}>Сайн байна уу, та хаашаа явах вэ?</AppText>

        {activeBooking ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Идэвхтэй захиалга руу очих"
            onPress={() => router.push({ pathname: '/passenger/active', params: { booking: activeBooking.id } })}
            style={({ pressed }) => [styles.active, pressed && styles.pressed]}>
            <View style={styles.grow}>
              <AppText size={15} weight="800">Идэвхтэй захиалга</AppText>
              <AppText size={12} tone="secondary">{activeBooking.route?.driverName ?? 'Жолооч'} · {activeBooking.status === 'REQUESTED' ? 'хариу хүлээж байна' : activeBooking.status === 'ACCEPTED' ? 'зөвшөөрсөн' : 'аялж байна'}</AppText>
            </View>
            <AppIcon name="forward" color={colors.textSecondary} />
          </Pressable>
        ) : null}

        <View style={styles.points}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Авах цэг: ${pickupName}`} onPress={() => openSearch('pickup')} style={({ pressed }) => [styles.point, pressed && styles.pressed]}>
            <View style={styles.pointIcon}><View style={[styles.dot, { backgroundColor: colors.indigoBright }]} /></View>
            <View style={styles.grow}>
              <AppText size={12} tone="secondary">Авах цэг</AppText>
              <AppText size={16} weight="800" numberOfLines={1}>{pickupName}</AppText>
            </View>
            <AppIcon name="locate" color={colors.textSecondary} />
          </Pressable>
          <View style={styles.divider} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Очих цэг: ${destinationPlace?.name ?? 'сонгоогүй'}`} onPress={() => openSearch('destination')} style={({ pressed }) => [styles.point, pressed && styles.pressed]}>
            <View style={[styles.pointIcon, styles.destinationIcon]}><View style={[styles.dot, { backgroundColor: colors.danger }]} /></View>
            <View style={styles.grow}>
              <AppText size={12} tone="secondary">Очих цэг</AppText>
              <AppText size={16} weight={destinationPlace ? '800' : '600'} tone={destinationPlace ? 'primary' : 'secondary'} numberOfLines={1}>{destinationPlace?.name ?? 'Хаашаа явах вэ?'}</AppText>
            </View>
            <AppIcon name="forward" color={colors.textSecondary} />
          </Pressable>
        </View>

        <LimeButton icon="search" title="Такси хайх" onPress={() => openSearch('destination')} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  mapArea: { flex: 1 },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.7 },

  header: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerActions: { flexDirection: 'row', gap: spacing.sm },

  active: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.lg, borderWidth: 1.5, borderColor: colors.indigoLine, backgroundColor: colors.surface },
  points: { borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.indigoSoft },
  point: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md },
  pointIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  destinationIcon: { backgroundColor: colors.dangerSoft },
  dot: { width: 12, height: 12, borderRadius: 6 },
  divider: { height: 1, backgroundColor: colors.border },
});
