import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoogleRouteMap, type MapLineSpec, type MapMarkerSpec } from '@/components/maps/GoogleRouteMap';
import { Avatar, LimeButton, PillButton, StatusStepper, TopBar } from '@/components/passenger/PassengerUI';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { SOSButton } from '@/components/ui/SOSButton';
import { ErrorState, LoadingState } from '@/components/ui/StateView';
import { cancelBooking, type CancelReason, type PassengerBooking } from '@/features/database/booking-repository';
import { fetchRideDriverPhoto } from '@/features/database/driver-verification-repository';
import { quoteTrip } from '@/features/demo/selectors';
import { distanceBetweenPointsKm } from '@/features/database/postgis';
import { useDemoStore } from '@/features/demo/store';
import { placeLabel } from '@/features/driver/remote-mapping';
import { useAddressLabel } from '@/features/maps/device-location';
import { useGoogleRoute } from '@/features/maps/use-google-route';
import type { GeoPoint, PlaceSuggestion } from '@/features/maps/types';
import { bookingDriver } from '@/features/passenger/live';
import { formatBookingTime, rideStepIndex, rideSteps } from '@/features/passenger/selectors';
import { isBookingEnded, useBooking } from '@/features/passenger/use-booking';
import { showNotice } from '@/features/ui/dialogs';
import { finishFlow } from '@/features/ui/navigation';
import { formatMnt } from '@/features/ui/format';
import { colors, radii, spacing } from '@/theme/tokens';
import { plainError } from '@/features/ui/errors';
import { CancelRideSheet } from '@/components/passenger/CancelRideSheet';

const statusText: Record<PassengerBooking['status'], { title: string; detail: string }> = {
  REQUESTED: { title: 'Жолоочийн хариуг хүлээж байна', detail: 'Жолооч зөвшөөрмөгц энд шууд харагдана.' },
  ACCEPTED: { title: 'Жолооч зөвшөөрлөө', detail: 'Жолоочийн зам дээрх суух цэг рүү алхаж очоод, суухдаа доорх кодоо жолоочид хэлээрэй.' },
  IN_PROGRESS: { title: 'Аялж байна', detail: 'Буух цэг дээр жолооч таныг буулгамагц төлбөрийн хэсэг нээгдэнэ. Тэндээс очих газар руугаа алхана.' },
  COMPLETED: { title: 'Та хүрлээ', detail: 'Аялал дууслаа.' },
  CANCELLED: { title: 'Захиалга цуцлагдсан', detail: 'Өөр жолооч сонгож дахин захиалж болно.' },
  REJECTED: { title: 'Жолооч татгалзлаа', detail: 'Санаа зоволтгүй, өөр жолооч сонгоод дахин хүсэлт илгээгээрэй.' },
  EXPIRED: { title: 'Жолоочоос хариу ирсэнгүй', detail: 'Хүсэлтийн хугацаа дууслаа. Өөр жолооч сонгоно уу.' },
};

const cancelText: Record<CancelReason, { title: string; detail: string }> = {
  passenger: { title: 'Та захиалгаа цуцаллаа', detail: 'Өөр жолооч сонгож дахин захиалж болно.' },
  driver: { title: 'Жолооч захиалгыг цуцаллаа', detail: 'Уучлаарай. Өөр жолооч сонгож дахин хүсэлт илгээнэ үү.' },
  no_show: { title: 'Жолооч таныг ирээгүй гэж тэмдэглэлээ', detail: 'Захиалга хаагдсан, төлбөр авахгүй. Өөр жолооч сонгож болно.' },
  abandoned: { title: 'Захиалга автоматаар хаагдлаа', detail: 'Аялал 12 цагийн дотор дуусаагүй тул хаасан. Төлбөр авахгүй.' },
};

/** Seconds left for the driver to answer, ticking once a second. */
function useSecondsLeft(expiresAt: string | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [expiresAt]);
  return expiresAt ? Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000)) : null;
}

function nameOf(place: PlaceSuggestion | null, point: GeoPoint | null): string {
  const same = place && point && Math.abs(place.location.latitude - point.latitude) < 1e-4 && Math.abs(place.location.longitude - point.longitude) < 1e-4;
  return same ? place.name : placeLabel(point);
}

/** A booking stored in Supabase: every state shown here comes from the driver's real actions. */
export function LiveRide({ bookingId }: { bookingId: string }) {
  const query = useBooking(bookingId);
  if (query.data) return <RideDetails booking={query.data} offline={query.isError} />;
  return (
    <View style={styles.page}>
      <TopBar title="Аяллыг хянах" left="home" />
      {query.isError
        ? <ErrorState title="Захиалга уншиж чадсангүй" description={query.error.message} actionLabel="Дахин оролдох" onAction={() => void query.refetch()} />
        : <LoadingState label="Захиалга уншиж байна…" />}
    </View>
  );
}

function RideDetails({ booking, offline }: { booking: PassengerBooking; offline: boolean }) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const pickupPlace = useDemoStore((state) => state.pickupPlace);
  const destinationPlace = useDemoStore((state) => state.destinationPlace);
  const [cancelling, setCancelling] = useState(false);
  const [askCancel, setAskCancel] = useState(false);

  const { pickup, dropoff, status, route } = booking;
  // The pickup and drop-off are points on the driver's route, so name them by their street.
  const pickupName = useAddressLabel(pickup, nameOf(pickupPlace, pickup));
  const dropoffName = useAddressLabel(dropoff, nameOf(destinationPlace, dropoff));
  const walkInMeters = pickupPlace && pickup ? Math.round(distanceBetweenPointsKm(pickupPlace.location, pickup) * 1250) : 0;
  const walkOutMeters = destinationPlace && dropoff ? Math.round(distanceBetweenPointsKm(dropoff, destinationPlace.location) * 1250) : 0;
  const driver = bookingDriver(booking);
  const quote = quoteTrip(driver);
  const ended = isBookingEnded(status);
  const failed = ended && status !== 'COMPLETED';
  const text = status === 'CANCELLED' && booking.cancelReason ? cancelText[booking.cancelReason] : statusText[status];
  const boarding = status === 'ACCEPTED' || status === 'IN_PROGRESS';
  // The link lives 5 minutes, so it is renewed a little earlier.
  const photo = useQuery({ queryKey: ['ride-driver-photo', booking.id], queryFn: () => fetchRideDriverPhoto(booking.id), enabled: boarding, staleTime: 240_000, refetchInterval: 240_000 }).data;
  const secondsLeft = useSecondsLeft(status === 'REQUESTED' ? booking.expiresAt : null);
  const routeQuery = useGoogleRoute(
    useMemo(() => (pickup ? { id: 'pickup', name: '', address: '', location: pickup } : null), [pickup]),
    useMemo(() => (dropoff ? { id: 'dropoff', name: '', address: '', location: dropoff } : null), [dropoff]),
  );
  const markers = useMemo<MapMarkerSpec[]>(
    () => [
      ...(pickupPlace && walkInMeters > 30 ? [{ id: 'me', coordinate: pickupPlace.location, title: 'Та энд байна', color: colors.indigoBright, variant: 'dot' as const }] : []),
      ...(pickup ? [{ id: 'pickup', coordinate: pickup, title: 'Суух цэг', glyph: 'Суух', color: colors.ink, textColor: colors.highlight, variant: 'label' as const }] : []),
      ...(dropoff ? [{ id: 'destination', coordinate: dropoff, title: 'Буух цэг', glyph: 'Буух', color: colors.indigo, variant: 'label' as const }] : []),
    ],
    [dropoff, pickup, pickupPlace, walkInMeters],
  );
  const walkLines = useMemo<MapLineSpec[]>(() => [
    ...(pickupPlace && pickup && walkInMeters > 30 ? [{ id: 'walk-in', coordinates: [pickupPlace.location, pickup], color: colors.textSecondary, dashed: true }] : []),
    ...(destinationPlace && dropoff && walkOutMeters > 30 ? [{ id: 'walk-out', coordinates: [dropoff, destinationPlace.location], color: colors.textSecondary, dashed: true }] : []),
  ], [destinationPlace, dropoff, pickup, pickupPlace, walkInMeters, walkOutMeters]);

  // The reason is asked so a stray tap never cancels; it is not stored yet (bookings.cancel_reason only says who).
  async function cancel() {
    setCancelling(true);
    try {
      const cancelled = await cancelBooking(booking.id);
      if (!cancelled) void showNotice('Цуцлах боломжгүй', 'Захиалгын төлөв өөрчлөгдсөн байна.');
    } catch (error) {
      void showNotice('Цуцалж чадсангүй', error instanceof Error ? plainError(error.message) : 'Дахин оролдоно уу.');
    }
    await Promise.all([queryClient.invalidateQueries({ queryKey: ['booking', booking.id] }), queryClient.invalidateQueries({ queryKey: ['active-booking'] })]);
    setCancelling(false);
    setAskCancel(false);
  }

  function pay() {
    // The payment screens read the finished trip from the store; the payment itself is simulated.
    useDemoStore.setState({ selectedDriver: driver, settledFareMnt: booking.finalPriceMnt, routeDetails: null, bookingStatus: 'COMPLETED' });
    router.push('/payment/checkout');
  }

  return (
    <View style={styles.page}>
      <TopBar title="Аяллыг хянах" left="home" />
      {failed ? null : <StatusStepper steps={rideSteps} current={rideStepIndex(status)} />}
      <View style={styles.map}>
        <GoogleRouteMap fill routeCoordinates={routeQuery.data?.coordinates} routeColor={colors.indigoBright} markers={markers} lines={walkLines} />
      </View>

      <ScrollView style={styles.sheet} contentContainerStyle={[styles.sheetContent, { paddingBottom: insets.bottom + spacing.xl }]}>
        <View accessibilityLiveRegion="polite" style={[styles.status, failed && styles.statusCancelled]}>
          <AppText size={17} weight="800">{text.title}</AppText>
          <AppText size={13} tone="secondary">{text.detail}</AppText>
          {status === 'ACCEPTED' && walkInMeters > 30 ? <AppText size={13} weight="800" style={styles.walkHint}>Суух цэг хүртэл {walkInMeters} м · ~{Math.max(1, Math.round(walkInMeters / 80))} мин алхана</AppText> : null}
          {secondsLeft !== null ? (
            <AppText size={12} weight="800" style={styles.countdown}>
              {secondsLeft > 0 ? `Хариу хүлээх хугацаа: ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}` : 'Хугацаа дууслаа, шалгаж байна…'}
            </AppText>
          ) : null}
          {offline ? <AppText size={12} style={styles.error}>Холболт тасарсан. Дахин оролдож байна…</AppText> : null}
        </View>

        <View style={styles.driverRow}>
          {boarding && photo
            ? <Image source={{ uri: photo }} contentFit="cover" accessibilityLabel={`${driver.name}, жолоочийн зураг`} style={styles.photo} />
            : <Avatar name={driver.name} size={52} />}
          <View style={styles.grow}>
            <AppText size={18} weight="800">{driver.name}</AppText>
            <AppText size={13} tone="secondary">
              {driver.rating > 0 ? `Үнэлгээ ${driver.rating.toFixed(1)}` : 'Шинэ жолооч'}{route ? ` · ${formatBookingTime(new Date(route.departureTime))} хөдөлнө` : ''}
            </AppText>
            <AppText size={12} weight="700" tone={driver.verified ? 'primary' : 'secondary'}>{driver.verified ? 'Баримт нь баталгаажсан' : 'Баримт нь шалгагдаагүй'}</AppText>
          </View>
        </View>

        {status === 'ACCEPTED' || status === 'IN_PROGRESS' ? (
          booking.vehicle ? (
            <View accessible accessibilityLabel={`Машин ${booking.vehicle.model}, улсын дугаар ${booking.vehicle.plate}`} style={styles.codeBox}>
              <View style={styles.grow}>
                <AppText size={16} weight="800">{booking.vehicle.model || 'Машин'}</AppText>
                <AppText size={12} tone="secondary">{photo ? 'Суухаасаа өмнө улсын дугаар, жолоочийн царайг тулгаж шалгаарай' : 'Суухаасаа өмнө улсын дугаарыг тулгаж шалгаарай'}</AppText>
              </View>
              <AppText size={20} weight="900" style={styles.plate}>{booking.vehicle.plate}</AppText>
            </View>
          ) : (
            <AppText size={13} tone="secondary">Машины мэдээлэл алга байна. Суухаасаа өмнө жолоочийн нэрийг асууж шалгаарай.</AppText>
          )
        ) : null}

        {!ended && booking.pin ? (
          <View style={styles.codeBox} accessibilityLabel={`Жолоочид үзүүлэх код ${booking.pin}`}>
            <AppIcon name="code" size={22} color={colors.indigoBright} />
            <AppText size={14} tone="secondary" style={styles.grow}>Жолоочид үзүүлэх код</AppText>
            <AppText size={26} weight="900" style={styles.code}>{booking.pin}</AppText>
          </View>
        ) : null}

        <View style={styles.tripInfo}>
          <AppText size={18} weight="800">{pickupName} → {dropoffName}</AppText>
          <AppText size={18} weight="800">{formatMnt(quote.farePerPassenger)}</AppText>
        </View>

        {status === 'COMPLETED' ? <LimeButton title="Төлбөр рүү" onPress={pay} /> : null}
        {failed ? <LimeButton icon="search" title="Өөр жолооч хайх" onPress={() => finishFlow(status === 'CANCELLED' && booking.cancelReason !== 'driver' ? '/' : '/passenger/matches')} /> : null}
        {status === 'REQUESTED' || status === 'ACCEPTED' ? (
          <PillButton icon="close" tone="danger" title={cancelling ? 'Цуцалж байна…' : 'Захиалгаа цуцлах'} onPress={() => { if (!cancelling) setAskCancel(true); }} />
        ) : null}
        {status === 'ACCEPTED' || status === 'IN_PROGRESS' ? <SOSButton /> : null}
      </ScrollView>
      <CancelRideSheet
        visible={askCancel}
        message={status === 'ACCEPTED' ? 'Жолооч таныг авахаар явж байна.' : 'Жолооч таны хүсэлтийг хараахан хариулаагүй байна.'}
        busy={cancelling}
        onClose={() => setAskCancel(false)}
        onConfirm={() => void cancel()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  grow: { flex: 1 },
  error: { color: colors.danger },
  countdown: { color: colors.indigo },
  map: { flex: 1, minHeight: 200 },
  sheet: { flexGrow: 0, flexShrink: 0, height: 400, marginTop: -radii.xl, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, backgroundColor: colors.surface },
  sheetContent: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 14, padding: spacing.lg },
  walkHint: { color: colors.indigo },
  status: { gap: spacing.xs, padding: 14, borderRadius: radii.lg, backgroundColor: colors.indigoSoft },
  statusCancelled: { backgroundColor: colors.dangerSoft },
  photo: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.indigoSoft },
  driverRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  codeBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 14, borderRadius: radii.lg, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.indigoTint },
  plate: { color: colors.indigo, letterSpacing: 1 },
  code: { color: colors.indigo, letterSpacing: 4 },
  tripInfo: { gap: spacing.xs },
});
