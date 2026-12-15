import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoogleRouteMap } from '@/components/maps/GoogleRouteMap';
import { LimeButton, OfferCard, TopBar } from '@/components/passenger/PassengerUI';
import { AppText } from '@/components/ui/AppText';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateView';
import { useAuthStore } from '@/features/auth/store';
import { createBooking, fetchActiveBooking } from '@/features/database/booking-repository';
import { isSupabaseConfigured } from '@/features/database/supabase';
import { quoteTrip } from '@/features/demo/selectors';
import { getAvailableDrivers } from '@/features/demo/service';
import { useDemoStore } from '@/features/demo/store';
import { placeLabel } from '@/features/driver/remote-mapping';
import { suggestDrivers } from '@/features/passenger/live';
import { useUserId } from '@/features/passenger/use-booking';
import { formatMnt } from '@/features/passenger/selectors';
import { showNotice } from '@/features/ui/dialogs';
import { colors, radii, spacing } from '@/theme/tokens';

export default function MatchesScreen() {
  const insets = useSafeAreaInsets();
  const route = useDemoStore();
  const queryClient = useQueryClient();
  const userId = useUserId();
  const leaveDemo = useAuthStore((state) => state.leaveDemo);
  const [sending, setSending] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const pickup = route.pickupPlace?.location;
  const dropoff = route.destinationPlace?.location;
  const query = useQuery({
    queryKey: ['available-drivers', userId, route.womenOnly],
    queryFn: () => getAvailableDrivers(route.womenOnly, userId),
    // New offers appear on their own while the passenger is looking.
    staleTime: 0,
    refetchInterval: isSupabaseConfigured ? 5_000 : false,
  });

  const live = query.data?.source === 'supabase';
  const distanceKm = route.routeDetails?.distanceKm;
  const offers = useMemo(() => {
    const drivers = query.data?.drivers ?? [];
    const suggested = live && pickup && dropoff && distanceKm != null ? suggestDrivers(drivers, { pickup, dropoff, distanceKm }) : drivers;
    return suggested.map((driver) => ({ driver, fareMnt: quoteTrip(driver, live ? undefined : distanceKm).farePerPassenger }));
  }, [distanceKm, dropoff, live, pickup, query.data?.drivers]);
  const selected = offers.find((offer) => offer.driver.id === route.selectedDriver?.id) ?? null;

  async function book() {
    if (!selected || !userId || !pickup || !dropoff) return;
    setSending(true);
    setBookingError(null);
    try {
      const existing = await fetchActiveBooking(userId);
      const bookingId = existing?.id ?? await createBooking({
        routeId: selected.driver.id,
        pickup,
        dropoff,
        sharedKm: selected.driver.sharedDistanceKm,
      });
      if (existing) void showNotice('Танд идэвхтэй захиалга байна', 'Шинээр захиалахын өмнө түүнийгээ дуусгах эсвэл цуцлана уу.');
      void queryClient.invalidateQueries({ queryKey: ['active-booking'] });
      router.replace({ pathname: '/passenger/active', params: { booking: bookingId } });
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : 'Захиалга үүсгэж чадсангүй.');
      void query.refetch();
    } finally {
      setSending(false);
    }
  }

  function continueWithDriver() {
    if (live) {
      if (userId) void book();
      else leaveDemo();
      return;
    }
    if (!route.selectedDriver) return;
    route.setBookingStatus('DRIVER_ARRIVING');
    router.push('/passenger/active');
  }

  return (
    <View style={styles.page}>
      <TopBar title="Санал болгосон такси" />

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + (offers.length ? 120 : spacing.xxl) }]}>
        <View style={styles.routeCard}>
          <AppText size={12} tone="secondary">{route.departureTime} · {route.pickup}</AppText>
          <AppText size={17} weight="800">→ {route.destination}</AppText>
          {route.routeDetails ? (
            <AppText size={12} weight="800" style={styles.indigo}>
              {route.routeDetails.distanceKm.toFixed(1)} км · ойролцоогоор {route.routeDetails.durationMinutes} мин
            </AppText>
          ) : null}
        </View>

        <GoogleRouteMap
          compact
          origin={route.pickupPlace?.location}
          destination={route.destinationPlace?.location}
          routeCoordinates={route.routeDetails?.coordinates}
          routeColor={colors.indigo}
        />

        <View style={styles.summaryRow}>
          <AppText size={17} weight="800">{offers.length ? `${offers.length} санал` : 'Ойрхон такси'}</AppText>
          <AppText size={12} tone="secondary">{live ? 'Шууд шинэчлэгдэнэ' : 'Демо өгөгдөл'}</AppText>
        </View>

        {query.isPending ? <LoadingState label="Такси хайж байна…" /> : null}
        {query.isError ? <ErrorState title="Такси хайж чадсангүй" description={query.error.message} actionLabel="Дахин оролдох" onAction={() => query.refetch()} /> : null}
        {query.data?.drivers.length === 0 ? <EmptyState title="Одоогоор такси алга" description="Жолооч санал гаргамагц энд автоматаар гарч ирнэ." /> : null}

        <View style={styles.list}>
          {offers.map(({ driver, fareMnt }) => (
            <OfferCard
              key={driver.id}
              selected={route.selectedDriver?.id === driver.id}
              onPress={() => route.selectDriver(driver)}
              offer={{
                destination: live && driver.route ? `→ ${placeLabel(driver.route.destination)}` : route.destination,
                detourKm: live ? driver.additionalDetourKm : undefined,
                priceMnt: fareMnt,
                departsInMin: driver.arrivalMinutes,
                seatsLeft: driver.availableSeats,
                driverName: driver.name,
                rating: driver.rating,
                vehicle: driver.vehicle,
              }}
            />
          ))}
        </View>
      </ScrollView>

      {offers.length ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>
          <LimeButton
            title={sending ? 'Илгээж байна…' : selected && live && !userId ? 'Нэвтэрч захиалах' : selected ? `Хүсэлт илгээх · ${formatMnt(selected.fareMnt)}` : 'Таксигаа сонгоно уу'}
            disabled={!selected || sending}
            onPress={continueWithDriver}
          />
          {bookingError ? <AppText size={12} style={[styles.center, styles.error]}>{bookingError}</AppText> : null}
          <AppText size={11} tone="secondary" style={styles.center}>{live ? 'Жолооч зөвшөөрсний дараа захиалга баталгаажна' : 'Захиалга бодитоор үүсэхгүй · Демо горим'}</AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: spacing.lg, gap: spacing.md },
  center: { textAlign: 'center' },
  error: { color: colors.danger },
  indigo: { color: colors.indigo },
  routeCard: { gap: spacing.xs, padding: 14, borderRadius: radii.lg, backgroundColor: colors.surfaceMuted },
  summaryRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: spacing.xs },
  list: { gap: spacing.md },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 6, paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
});
