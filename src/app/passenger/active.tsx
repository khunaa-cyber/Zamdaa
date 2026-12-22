import { canTransitionBooking } from '@domain/state-machines/booking';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoogleRouteMap, type MapMarkerSpec } from '@/components/maps/GoogleRouteMap';
import { LiveRide } from '@/components/passenger/LiveRide';
import { Avatar, CircleButton, LimeButton, PillButton, StatusStepper, TopBar } from '@/components/passenger/PassengerUI';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { SOSButton } from '@/components/ui/SOSButton';
import { demoRoute, selectedDemoDriver } from '@/features/demo/fixtures';
import { quoteTrip } from '@/features/demo/selectors';
import { useDemoStore } from '@/features/demo/store';
import { demoCurrentPlace } from '@/features/passenger/fixtures';
import { demoApproachPath, formatBookingTime, pointAlongPath, rideStatusLabel, rideStepIndex, rideSteps } from '@/features/passenger/selectors';
import { showNotice } from '@/features/ui/dialogs';
import { useCountdown } from '@/hooks/use-countdown';
import { formatMnt } from '@/features/ui/format';
import { colors, radii, spacing } from '@/theme/tokens';
import { DemoOnly } from '@/components/ui/DemoOnly';
import { CancelRideSheet } from '@/components/passenger/CancelRideSheet';

const ARRIVAL_SECONDS = 240;

export default function ActiveRideScreen() {
  const { booking } = useLocalSearchParams<{ booking?: string }>();
  // Without a booking id only a guest's simulated ride exists; signed-in users never see it.
  return booking ? <LiveRide bookingId={booking} /> : <DemoOnly title="Идэвхтэй аялал алга"><DemoRide /></DemoOnly>;
}

/** Simulated ride, used only when no Supabase project is configured. */
function DemoRide() {
  const insets = useSafeAreaInsets();
  const seconds = useCountdown(ARRIVAL_SECONDS);
  const [bookedAt] = useState(() => new Date());
  const [askCancel, setAskCancel] = useState(false);

  const selectedDriver = useDemoStore((state) => state.selectedDriver);
  const bookingStatus = useDemoStore((state) => state.bookingStatus);
  const setBookingStatus = useDemoStore((state) => state.setBookingStatus);
  const routeDetails = useDemoStore((state) => state.routeDetails);
  const pickup = useDemoStore((state) => state.pickup);
  const destination = useDemoStore((state) => state.destination);
  const pickupPlace = useDemoStore((state) => state.pickupPlace);
  const destinationPlace = useDemoStore((state) => state.destinationPlace);

  const driver = selectedDriver ?? selectedDemoDriver;
  // The fare covers the part ridden with the driver, as on the matches screen.
  const fare = quoteTrip(driver);
  const pickupPoint = pickupPlace?.location ?? demoCurrentPlace.location;

  // Demo: the countdown reaching zero moves the booking to "driver arrived".
  useEffect(() => {
    if (seconds === 0 && bookingStatus === 'DRIVER_ARRIVING') setBookingStatus('DRIVER_ARRIVED');
  }, [bookingStatus, seconds, setBookingStatus]);

  const approachPath = useMemo(() => demoApproachPath(pickupPoint), [pickupPoint]);
  const arriving = bookingStatus === 'DRIVER_ARRIVING' || bookingStatus === 'ACCEPTED';
  const carPoint = arriving ? pointAlongPath(approachPath, 1 - seconds / ARRIVAL_SECONDS) : null;

  const markers = useMemo<MapMarkerSpec[]>(
    () => [
      { id: 'pickup', coordinate: pickupPoint, title: 'Авах цэг', color: colors.highlight, variant: 'dot' },
      ...(destinationPlace ? [{ id: 'destination', coordinate: destinationPlace.location, title: 'Очих цэг', color: colors.danger, variant: 'dot' as const }] : []),
      ...(carPoint ? [{ id: 'car', coordinate: carPoint, title: driver.name, color: colors.indigoBright, variant: 'dot' as const, fit: false }] : []),
    ],
    [carPoint, destinationPlace, driver.name, pickupPoint],
  );

  // The driver's approach, then the ride itself (a straight line when no route was calculated).
  const trackedPath = useMemo(
    () => [...approachPath, ...(routeDetails?.coordinates ?? (destinationPlace ? [destinationPlace.location] : []))],
    [approachPath, destinationPlace, routeDetails],
  );

  const minutes = Math.floor(seconds / 60);
  const remainder = (seconds % 60).toString().padStart(2, '0');
  const step = rideStepIndex(bookingStatus);

  function completeRide() {
    setBookingStatus('COMPLETED');
    router.push('/payment/checkout');
  }

  function cancelRide() {
    setAskCancel(false);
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
          dashed
          routeCoordinates={trackedPath}
          routeColor={colors.indigoBright}
          markers={markers}
        />
      </View>

      <ScrollView style={styles.sheet} contentContainerStyle={[styles.sheetContent, { paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={styles.driverRow}>
          <Avatar name={driver.name} size={52} />
          <View style={styles.grow}>
            <AppText size={18} weight="800">{driver.name}</AppText>
            <AppText size={13} tone="secondary" numberOfLines={1}>{driver.vehicle} · {driver.plateNumber}</AppText>
          </View>
          <CircleButton
            icon="info"
            label="Жолоочийн мэдээлэл"
            onPress={() => void showNotice(driver.name, `Үнэлгээ ${driver.rating.toFixed(1)} · ${driver.completedTrips} аялал${driver.verified ? ' · Баталгаажсан' : ''}\nМашины улсын дугаар болон жолоочийн мэдээллийг тулгаж шалгаарай.`)}
          />
        </View>

        <View style={styles.codeBox} accessibilityLabel={`Жолоочид үзүүлэх код ${demoRoute.ridePin}`}>
          <AppIcon name="code" size={22} color={colors.indigoBright} />
          <AppText size={14} tone="secondary" style={styles.grow}>Жолоочид үзүүлэх код</AppText>
          <AppText size={26} weight="900" style={[styles.indigo, styles.code]}>{demoRoute.ridePin}</AppText>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.statusPill}>
            <AppText size={12} weight="800" style={styles.indigo}>{rideStatusLabel(bookingStatus)}{arriving ? ` · ${minutes}:${remainder}` : ''}</AppText>
          </View>
          <AppText size={13} tone="secondary">{formatBookingTime(bookedAt)}</AppText>
        </View>

        <View style={styles.tripInfo}>
          <AppText size={18} weight="800">{pickup} → {destination}</AppText>
          <AppText size={18} weight="800">{formatMnt(fare.farePerPassenger)}</AppText>
        </View>

        <PillButton
          icon="close"
          tone="danger"
          title="Захиалгаа цуцлах"
          onPress={() => setAskCancel(true)}
        />

        <View style={styles.actions}>
          <PillButton icon="phone" title="Залгах" style={styles.grow} onPress={() => void showNotice('Демо дуудлага', 'Бодит утасны дуудлага хийхгүй.')} />
          <PillButton title="Мессеж" style={styles.grow} onPress={() => void showNotice('Демо мессеж', 'Бодит SMS илгээхгүй.')} />
          <PillButton title="Хуваалцах" style={styles.grow} onPress={() => void showNotice('Демо холбоос', 'Хугацаатай демо хуваалцах холбоос үүсгэлээ.')} />
        </View>

        <SOSButton />
        <LimeButton title="Аялал дуусгах · Төлбөр" onPress={completeRide} />
      </ScrollView>
      <CancelRideSheet visible={askCancel} message="Жолооч тан руу ирж байна." onClose={() => setAskCancel(false)} onConfirm={cancelRide} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  grow: { flex: 1 },
  indigo: { color: colors.indigo },
  map: { flex: 1, minHeight: 200 },

  sheet: { flexGrow: 0, flexShrink: 0, height: 380, marginTop: -radii.xl, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, backgroundColor: colors.surface },
  sheetContent: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 14, padding: spacing.lg },
  driverRow: { flexDirection: 'row', alignItems: 'center', gap: 14, },

  codeBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 14, borderRadius: radii.lg, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.indigoTint },
  code: { letterSpacing: 4 },

  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusPill: { paddingHorizontal: spacing.md, paddingVertical: 5, borderRadius: radii.pill, backgroundColor: colors.indigoSoft },
  tripInfo: { gap: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
