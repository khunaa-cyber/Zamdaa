import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoogleRouteMap } from '@/components/maps/GoogleRouteMap';
import { LimeButton, OfferCard, TopBar } from '@/components/passenger/PassengerUI';
import { AppText } from '@/components/ui/AppText';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateView';
import { calculateDemoFare } from '@/features/demo/selectors';
import { getAvailableDrivers } from '@/features/demo/service';
import { useDemoStore } from '@/features/demo/store';
import { formatMnt } from '@/features/passenger/selectors';
import { colors, radii, spacing } from '@/theme/tokens';

export default function MatchesScreen() {
  const insets = useSafeAreaInsets();
  const route = useDemoStore();
  const query = useQuery({
    queryKey: ['available-drivers', route.pickup, route.destination, route.womenOnly],
    queryFn: () => getAvailableDrivers(route.womenOnly),
  });

  const offers = (query.data?.drivers ?? []).map((driver) => {
    const distanceKm = route.routeDetails?.distanceKm ?? driver.sharedDistanceKm;
    return { driver, distanceKm, fareMnt: calculateDemoFare(distanceKm, driver.additionalDetourKm).farePerPassenger };
  });
  const selected = offers.find((offer) => offer.driver.id === route.selectedDriver?.id) ?? null;

  function continueWithDriver() {
    if (!route.selectedDriver) return;
    route.setBookingStatus('DRIVER_ARRIVING');
    router.push('/passenger/active');
  }

  return (
    <View style={styles.page}>
      <TopBar title="Тохирох жолоочид" />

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
          <AppText size={17} weight="800">{offers.length ? `${offers.length} санал` : 'Ойрхон жолооч'}</AppText>
          <AppText size={12} tone="secondary">{query.data?.source === 'supabase' ? 'Supabase live data' : 'Демо fallback'}</AppText>
        </View>

        {query.isPending ? <LoadingState label="Жолооч хайж байна…" /> : null}
        {query.isError ? <ErrorState title="Жолооч хайж чадсангүй" description={query.error.message} actionLabel="Дахин оролдох" onAction={() => query.refetch()} /> : null}
        {query.data?.drivers.length === 0 ? <EmptyState title="Одоогоор жолооч алга" description="Supabase-д published төлөвтэй, сул суудалтай маршрут нэмнэ үү." /> : null}

        <View style={styles.list}>
          {offers.map(({ driver, fareMnt }) => (
            <OfferCard
              key={driver.id}
              selected={route.selectedDriver?.id === driver.id}
              onPress={() => route.selectDriver(driver)}
              offer={{
                destination: route.destination,
                priceMnt: fareMnt,
                departsInMin: driver.arrivalMinutes,
                seatsLeft: driver.availableSeats,
                seatsTotal: driver.availableSeats,
                driverName: driver.name,
                rating: driver.rating,
                vehicle: driver.vehicle,
                verified: driver.verified,
              }}
            />
          ))}
        </View>
      </ScrollView>

      {offers.length ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>
          <LimeButton
            title={selected ? `Хүсэлт илгээх · ${formatMnt(selected.fareMnt)}` : 'Жолоочоо сонгоно уу'}
            disabled={!selected}
            onPress={continueWithDriver}
          />
          <AppText size={11} tone="secondary" style={styles.center}>Захиалга бодитоор үүсэхгүй · Демо горим</AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: spacing.lg, gap: spacing.md },
  center: { textAlign: 'center' },
  indigo: { color: colors.indigo },
  routeCard: { gap: spacing.xs, padding: 14, borderRadius: radii.lg, backgroundColor: colors.surfaceMuted },
  summaryRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: spacing.xs },
  list: { gap: spacing.md },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 6, paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
});
