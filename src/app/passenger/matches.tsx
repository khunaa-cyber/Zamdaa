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
import { calculateDemoFare } from '@/features/demo/selectors';
import { useDemoStore } from '@/features/demo/store';
import { colors, radii, spacing } from '@/theme/tokens';

export default function MatchesScreen() {
  const route = useDemoStore();
  const query = useQuery({ queryKey: ['demo-drivers', route.pickup, route.destination], queryFn: getDemoDrivers });

  function continueWithDriver() {
    if (!route.selectedDriverId) return;
    route.setBookingStatus('DRIVER_ARRIVING');
    router.push('/passenger/active');
  }

  return (
    <View style={styles.page}>
      <ScreenContainer>
        <ScreenHeader title="Тохирох жолоочид" back />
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
          <AppText size={12} tone="secondary">Хөлс ба тойруу замаар эрэмбэлэв</AppText>
        </View>

        {query.isPending ? <LoadingState label="Жолооч хайж байна…" /> : null}
        {query.isError ? <ErrorState title="Жолооч хайж чадсангүй" description="Демо өгөгдлийг дахин ачаална уу." actionLabel="Дахин оролдох" onAction={() => query.refetch()} /> : null}
        {query.data?.length === 0 ? <EmptyState title="Одоогоор жолооч алга" description="Явах цагаа өөрчлөөд дахин хайгаарай." /> : null}
        <View style={styles.list}>
          {query.data?.map((driver) => {
            const distanceKm = route.routeDetails?.distanceKm ?? driver.sharedDistanceKm;
            const fare = calculateDemoFare(distanceKm, driver.additionalDetourKm);
            return <DriverCard key={driver.id} driver={driver} fareMnt={fare.farePerPassenger} distanceKm={distanceKm} selected={route.selectedDriverId === driver.id} onPress={() => route.selectDriver(driver.id)} />;
          })}
        </View>

        {query.data?.length ? (
          <View style={styles.actions}>
            <AppButton title={route.selectedDriverId ? 'Хүсэлт илгээх' : 'Жолоочоо сонгоно уу'} disabled={!route.selectedDriverId} onPress={continueWithDriver} />
            <AppText size={11} tone="secondary" style={styles.center}>Демо хүсэлт · Жолоочид бодит мэдэгдэл очихгүй</AppText>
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
  list: { gap: spacing.md },
  actions: { marginTop: spacing.lg, gap: spacing.sm },
  center: { textAlign: 'center' },
});
