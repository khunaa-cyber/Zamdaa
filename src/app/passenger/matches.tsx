import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { GoogleRouteMap } from '@/components/maps/GoogleRouteMap';
import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { BottomNav } from '@/components/ui/BottomNav';
import { DriverCard } from '@/components/ui/DriverCard';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateView';
import { getDemoDrivers } from '@/features/demo/service';
import { quoteTrip, rankDemoDrivers } from '@/features/demo/selectors';
import { useDemoStore } from '@/features/demo/store';
import { colors, radii, spacing } from '@/theme/tokens';

export default function MatchesScreen() {
  const route = useDemoStore();
  const query = useQuery({ queryKey: ['demo-drivers', route.pickup, route.destination], queryFn: getDemoDrivers });
  const drivers = query.data ? rankDemoDrivers(query.data, route.womenOnly) : [];
  const hasWomanDriver = drivers.some((driver) => driver.gender === 'female');

  function continueWithDriver() {
    if (!route.selectedDriverId) return;
    route.setBookingStatus('DRIVER_ARRIVING');
    router.push('/passenger/active');
  }

  return (
    <View style={styles.page}>
      <ScreenContainer>
        <ScreenHeader title="Тохирох жолоочид" back backFallback="/" />
        <View style={styles.routeCard}>
          <AppText size={12} tone="secondary">{route.departureTime} · {route.pickup}</AppText>
          <AppText weight="800">→ {route.destination}</AppText>
          {route.routeDetails ? <AppText size={12} weight="800" style={styles.routeMetric}>{route.routeDetails.distanceKm.toFixed(1)} км · ойролцоогоор {route.routeDetails.durationMinutes} мин</AppText> : null}
        </View>
        <GoogleRouteMap
          compact
          origin={route.pickupPlace?.location}
          destination={route.destinationPlace?.location}
          routeCoordinates={route.routeDetails?.coordinates}
          encodedPolyline={route.routeDetails?.encodedPolyline}
        />

        <View style={styles.summaryRow}>
          <AppText weight="900">Ойрхон жолооч</AppText>
          <AppText size={12} tone="secondary">{route.womenOnly ? 'Эмэгтэй жолооч эхэнд' : 'Тойруу зам, ирэх хугацаагаар'}</AppText>
        </View>
        {route.womenOnly && query.data && !hasWomanDriver ? (
          <View style={styles.notice}><AppText size={12}>Одоогоор эмэгтэй жолооч алга. Бусад баталгаажсан жолоочийг харуулж байна.</AppText></View>
        ) : null}

        {query.isPending ? <LoadingState label="Жолооч хайж байна…" /> : null}
        {query.isError ? <ErrorState title="Жолооч хайж чадсангүй" description="Демо өгөгдлийг дахин ачаална уу." actionLabel="Дахин оролдох" onAction={() => query.refetch()} /> : null}
        {query.data?.length === 0 ? <EmptyState title="Одоогоор жолооч алга" description="Явах цагаа өөрчлөөд дахин хайгаарай." /> : null}
        <View style={styles.list}>
          {drivers.map((driver) => {
            const quote = quoteTrip(driver, route.routeDetails?.distanceKm);
            return <DriverCard key={driver.id} driver={driver} fareMnt={quote.farePerPassenger} distanceKm={quote.distanceKm} selected={route.selectedDriverId === driver.id} onPress={() => route.selectDriver(driver.id)} />;
          })}
        </View>

        {drivers.length ? (
          <View style={styles.actions}>
            <AppButton title={route.selectedDriverId ? 'Хүсэлт илгээх' : 'Жолоочоо сонгоно уу'} disabled={!route.selectedDriverId} onPress={continueWithDriver} />
            <AppText size={11} tone="secondary" style={styles.center}>Үнэ: 2 зорчигч зардал хуваасан тооцоо · Демо хүсэлт</AppText>
          </View>
        ) : null}
      </ScreenContainer>
      <BottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  routeCard: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.md, marginBottom: spacing.md, gap: spacing.xs },
  routeMetric: { color: colors.primary },
  summaryRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md, marginTop: spacing.lg, marginBottom: spacing.sm },
  notice: { backgroundColor: colors.warningSoft, borderRadius: radii.md, padding: spacing.md, marginBottom: spacing.sm },
  list: { gap: spacing.md },
  actions: { marginTop: spacing.lg, gap: spacing.sm },
  center: { textAlign: 'center' },
});
