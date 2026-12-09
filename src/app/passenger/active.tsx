import { canTransitionBooking } from '@domain/state-machines/booking';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoogleRouteMap, type MapMarkerSpec } from '@/components/maps/GoogleRouteMap';
import { Avatar, InkBadge, LimeButton, PillButton, StatusStepper, TopBar } from '@/components/passenger/PassengerUI';
import { AppText } from '@/components/ui/AppText';
import { SOSButton } from '@/components/ui/SOSButton';
import { demoRoute, selectedDemoDriver } from '@/features/demo/fixtures';
import { calculateDemoFare } from '@/features/demo/selectors';
import { useDemoStore } from '@/features/demo/store';
import { demoCurrentPlace } from '@/features/passenger/fixtures';
import { demoApproachPath, formatBookingTime, formatMnt, pointAlongPath, rideStatusLabel, rideStepIndex, rideSteps } from '@/features/passenger/selectors';
import { showNotice } from '@/features/ui/dialogs';
import { useCountdown } from '@/hooks/use-countdown';
import { colors, radii, spacing } from '@/theme/tokens';

const ARRIVAL_SECONDS = 240;

export default function ActiveRideScreen() {
  const insets = useSafeAreaInsets();
  const seconds = useCountdown(ARRIVAL_SECONDS);
  const [bookedAt] = useState(() => new Date());
  const [confirmCancel, setConfirmCancel] = useState(false);

  const selectedDriver = useDemoStore((state) => state.selectedDriver);
  const bookingStatus = useDemoStore((state) => state.bookingStatus);
  const setBookingStatus = useDemoStore((state) => state.setBookingStatus);
  const routeDetails = useDemoStore((state) => state.routeDetails);
  const pickup = useDemoStore((state) => state.pickup);
  const destination = useDemoStore((state) => state.destination);
  const pickupPlace = useDemoStore((state) => state.pickupPlace);
  const destinationPlace = useDemoStore((state) => state.destinationPlace);

  const driver = selectedDriver ?? selectedDemoDriver;
  const fare = calculateDemoFare(routeDetails?.distanceKm ?? driver.sharedDistanceKm, driver.additionalDetourKm);
  const pickupPoint = pickupPlace?.location ?? demoCurrentPlace.location;

  // Demo: the countdown reaching zero moves the booking to "driver arrived".
  useEffect(() => {
    if (seconds === 0 && bookingStatus === 'DRIVER_ARRIVING') setBookingStatus('DRIVER_ARRIVED');
  }, [bookingStatus, seconds, setBookingStatus]);

  const approachPath = useMemo(() => demoApproachPath(pickupPoint), [pickupPoint]);
  const arriving = bookingStatus === 'DRIVER_ARRIVING' || bookingStatus === 'ACCEPTED';
  const carPoint = arriving ? pointAlongPath(approachPath, 1 - seconds / ARRIVAL_SECONDS) : null;

  const markers = useMemo<MapMarkerSpec[]>(
    () => (carPoint ? [{ id: 'car', coordinate: carPoint, title: driver.name, color: colors.indigo, glyph: '🚐', fit: false }] : []),
    [carPoint, driver.name],
  );

  const minutes = Math.floor(seconds / 60);
  const remainder = (seconds % 60).toString().padStart(2, '0');
  const step = rideStepIndex(bookingStatus);

  function completeRide() {
    setBookingStatus('COMPLETED');
    router.push('/payment/checkout');
  }

  function cancelRide() {
    if (!confirmCancel) {
      setConfirmCancel(true);
      return;
    }
    if (canTransitionBooking(bookingStatus, 'CANCELLED')) setBookingStatus('CANCELLED');
    router.replace('/');
  }

  return (
    <View style={styles.page}>
      <TopBar title="Аяллыг хянах" left="home" />
      <StatusStepper steps={rideSteps} current={step} />

      <View style={styles.map}>
        <GoogleRouteMap
          fill
          origin={pickupPoint}
          destination={destinationPlace?.location}
          routeCoordinates={routeDetails?.coordinates}
          routeColor={colors.indigoLine}
          markers={markers}
        />
        <InkBadge label={arriving ? `🚐 ${minutes}:${remainder}-д ирнэ` : `🔒 Код: ${demoRoute.ridePin}`} style={styles.badge} />
      </View>

      <ScrollView style={styles.sheet} contentContainerStyle={[styles.sheetContent, { paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={styles.driverRow}>
          <Avatar name={driver.name} size={52} />
          <View style={styles.grow}>
            <AppText size={18} weight="800">{driver.name}</AppText>
            <AppText size={13} tone="secondary" numberOfLines={1}>{driver.vehicle} · {driver.plateNumber}</AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Жолоочийн мэдээлэл"
            hitSlop={10}
            onPress={() => void showNotice(driver.name, `★ ${driver.rating.toFixed(1)} · ${driver.completedTrips} аялал${driver.verified ? ' · Баталгаажсан' : ''}\nМашины улсын дугаар болон жолоочийн мэдээллийг тулгаж шалгаарай.`)}
            style={styles.info}>
            <AppText size={16} weight="800" tone="secondary">i</AppText>
          </Pressable>
        </View>

        <View style={styles.codeBox} accessibilityLabel={`Жолоочид үзүүлэх код ${demoRoute.ridePin}`}>
          <View style={styles.codeIcon}><AppText size={10} weight="900" style={styles.indigo}>123</AppText></View>
          <AppText size={14} tone="secondary" style={styles.grow}>Жолоочид үзүүлэх код</AppText>
          <AppText size={34} weight="900" style={[styles.indigo, styles.code]}>{demoRoute.ridePin}</AppText>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.statusPill}>
            <AppText size={12} weight="800" style={styles.indigo}>{rideStatusLabel(bookingStatus)}</AppText>
          </View>
          <AppText size={13} tone="secondary">{formatBookingTime(bookedAt)}</AppText>
        </View>

        <View style={styles.tripInfo}>
          <AppText size={20} weight="800">{pickup} → {destination}</AppText>
          <AppText size={16} weight="600">{formatMnt(fare.farePerPassenger)}</AppText>
        </View>

        <View style={styles.actions}>
          <PillButton glyph="✆" title="Залгах" style={styles.grow} onPress={() => void showNotice('Демо дуудлага', 'Бодит утасны дуудлага хийхгүй.')} />
          <PillButton glyph="✉" title="Мессеж" style={styles.grow} onPress={() => void showNotice('Демо мессеж', 'Бодит SMS илгээхгүй.')} />
          <PillButton glyph="↗" title="Хуваалцах" style={styles.grow} onPress={() => void showNotice('Демо холбоос', 'Хугацаатай демо хуваалцах холбоос үүсгэлээ.')} />
        </View>

        <SOSButton />
        <LimeButton title="Аялал дуусгах · Төлбөр" onPress={completeRide} />
        <PillButton
          glyph="✕"
          tone="danger"
          title={confirmCancel ? 'Дахин дарж цуцлахаа баталгаажуулна уу' : 'Захиалгаа цуцлах'}
          onPress={cancelRide}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  grow: { flex: 1 },
  indigo: { color: colors.indigo },
  map: { height: 300 },
  badge: { position: 'absolute', top: spacing.md, right: spacing.lg },

  sheet: { flex: 1, marginTop: -radii.xl, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, backgroundColor: colors.surface },
  sheetContent: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 14, padding: spacing.lg },
  driverRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  info: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, borderColor: colors.textSecondary, alignItems: 'center', justifyContent: 'center' },

  codeBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 14, borderRadius: radii.lg, borderWidth: 1.5, borderColor: colors.indigoLine, backgroundColor: colors.indigoTint },
  codeIcon: { paddingHorizontal: 4, paddingVertical: 3, borderRadius: 4, borderWidth: 1.5, borderColor: colors.indigo },
  code: { letterSpacing: 4 },

  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusPill: { paddingHorizontal: spacing.md, paddingVertical: 5, borderRadius: radii.pill, backgroundColor: colors.indigoSoft },
  tripInfo: { gap: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
