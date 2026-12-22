import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoogleRouteMap, type MapLineSpec, type MapMarkerSpec } from '@/components/maps/GoogleRouteMap';
import { LimeButton, RouteMatchCard, TopBar } from '@/components/passenger/PassengerUI';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateView';
import { useAuthStore } from '@/features/auth/store';
import { createBooking, fetchActiveBooking } from '@/features/database/booking-repository';
import { isSupabaseConfigured } from '@/features/database/supabase';
import type { DemoDriver } from '@/features/demo/fixtures';
import { getAvailableDrivers } from '@/features/demo/service';
import { useDemoStore } from '@/features/demo/store';
import { useAddressLabel } from '@/features/maps/device-location';
import { placeLabel } from '@/features/driver/remote-mapping';
import { driverPath, matchRoutes, MAX_WALK_METERS, nearMisses, type NoMatchReason, type RouteMatch } from '@/features/passenger/ride-along';
import { useUserId } from '@/features/passenger/use-booking';
import { showNotice } from '@/features/ui/dialogs';
import { formatMnt } from '@/features/ui/format';
import { colors, radii, spacing } from '@/theme/tokens';
import { plainError } from '@/features/ui/errors';

function clockIn(minutes: number, now = new Date()): string {
  const at = new Date(now.getTime() + minutes * 60_000);
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

function missText(reason: NoMatchReason): string {
  switch (reason.kind) {
    case 'wrong_way': return 'Эсрэг чиглэлд явна: таны очих газрыг эхэлж өнгөрнө.';
    case 'too_far': return `Таны зам руу ${(reason.walkMeters / 1000).toFixed(1)} км алхах шаардлагатай (дээд тал нь ${MAX_WALK_METERS / 1000} км).`;
    case 'too_short': return 'Таны чиглэлээр хэт богино хэсэг явна: алхсан нь дээр.';
    case 'too_late': return `Машин суух цэг дээр ${reason.carAtPickupMinutes} мин-д ирэх тул та амжиж алхахгүй.`;
  }
}

/** A card for one route; the route's ends are named by their real street addresses. */
function MatchItem({ match, selected, onPress }: { match: RouteMatch; selected: boolean; onPress: () => void }) {
  const ends = match.driver.route;
  const fromName = useAddressLabel(match.driver.routeName ? null : ends?.origin, match.driver.routeName?.from ?? placeLabel(ends?.origin ?? null));
  const toName = useAddressLabel(match.driver.routeName ? null : ends?.destination, match.driver.routeName?.to ?? placeLabel(ends?.destination ?? null));
  return (
    <RouteMatchCard
      selected={selected}
      onPress={onPress}
      match={{
        driverName: match.driver.name,
        rating: match.driver.rating,
        vehicle: match.driver.vehicle,
        priceMnt: match.fareMnt,
        seatsLeft: match.driver.availableSeats,
        routeLabel: ends ? `Жолоочийн чиглэл: ${fromName} → ${toName}` : 'Жолоочийн маршрут',
        walkToMeters: match.plan.walkToPickupMeters,
        walkToMinutes: match.plan.walkToPickupMinutes,
        rideKm: match.plan.rideKm,
        rideMinutes: match.plan.rideMinutes,
        walkFromMeters: match.plan.walkFromDropoffMeters,
        walkFromMinutes: match.plan.walkFromDropoffMinutes,
        carAtPickupMinutes: match.carAtPickupMinutes,
        leaveInMinutes: match.leaveInMinutes,
        arriveClock: clockIn(match.arriveInMinutes),
        pickupAtDoor: match.plan.pickupAtDoor ? { detourKm: match.plan.detourKm ?? 0 } : undefined,
      }}
    />
  );
}

/**
 * Drivers' routes that pass near the passenger's trip. The route never bends
 * for a passenger: they walk to a point on it, ride, and get off near where
 * they are going.
 */
export default function MatchesScreen() {
  const insets = useSafeAreaInsets();
  const route = useDemoStore();
  const queryClient = useQueryClient();
  const userId = useUserId();
  const leaveDemo = useAuthStore((state) => state.leaveDemo);
  const [sending, setSending] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const from = route.pickupPlace?.location;
  const to = route.destinationPlace?.location;
  const query = useQuery({
    queryKey: ['available-drivers', userId, route.womenOnly],
    queryFn: () => getAvailableDrivers(route.womenOnly, userId),
    // New routes appear on their own while the passenger is looking.
    staleTime: 0,
    refetchInterval: isSupabaseConfigured ? 5_000 : false,
  });

  const live = query.data?.source === 'supabase';
  const matches = useMemo<RouteMatch[]>(() => {
    if (!from || !to) return [];
    const drivers = (query.data?.drivers ?? []).filter((driver) => live || !route.womenOnly || (driver as DemoDriver).gender === 'female');
    return matchRoutes(drivers, { from, to });
  }, [from, live, query.data?.drivers, route.womenOnly, to]);
  const selected = matches.find((match) => match.driver.id === selectedId) ?? matches[0] ?? null;
  const misses = useMemo(() => {
    if (!from || !to || matches.length > 0) return [];
    return nearMisses(query.data?.drivers ?? [], { from, to });
  }, [from, matches.length, query.data?.drivers, to]);

  const lines = useMemo<MapLineSpec[]>(() => {
    if (!selected || !from || !to) return [];
    return [
      { id: 'driver-path', coordinates: driverPath(selected.driver), color: colors.indigoLine, width: 6 },
      { id: 'walk-in', coordinates: [from, selected.plan.pickup], color: colors.textSecondary, dashed: true },
      { id: 'walk-out', coordinates: [selected.plan.dropoff, to], color: colors.textSecondary, dashed: true },
    ];
  }, [from, selected, to]);
  const markers = useMemo<MapMarkerSpec[]>(() => (selected ? [
    { id: 'board', coordinate: selected.plan.pickup, title: 'Энд сууна', glyph: 'Суух', color: colors.ink, textColor: colors.highlight, variant: 'label' },
    { id: 'alight', coordinate: selected.plan.dropoff, title: 'Энд буух', glyph: 'Буух', color: colors.indigo, variant: 'label' },
  ] : []), [selected]);

  async function book(match: RouteMatch) {
    if (!userId) return;
    setSending(true);
    setBookingError(null);
    try {
      const existing = await fetchActiveBooking(userId);
      // Points on the driver's path need no detour; a door pickup asks the server for one within the driver's limit.
      const bookingId = existing?.id ?? await createBooking({
        routeId: match.driver.id,
        pickup: match.plan.pickup,
        dropoff: match.plan.dropoff,
        sharedKm: match.plan.rideKm,
      });
      if (existing) void showNotice('Танд идэвхтэй захиалга байна', 'Шинээр захиалахын өмнө түүнийгээ дуусгах эсвэл цуцлана уу.');
      void queryClient.invalidateQueries({ queryKey: ['active-booking'] });
      router.replace({ pathname: '/passenger/active', params: { booking: bookingId } });
    } catch (error) {
      setBookingError(error instanceof Error ? plainError(error.message) : 'Захиалга үүсгэж чадсангүй.');
      void query.refetch();
    } finally {
      setSending(false);
    }
  }

  function request() {
    if (!selected) return;
    if (live) {
      if (userId) void book(selected);
      else leaveDemo();
      return;
    }
    route.selectDriver(selected.driver);
    route.setBookingStatus('DRIVER_ARRIVING');
    router.push('/passenger/active');
  }

  return (
    <View style={styles.page}>
      <TopBar title="Таны чиглэлийн жолооч" />

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + (matches.length ? 130 : spacing.xxl) }]}>
        <View style={styles.routeCard}>
          <AppText size={12} tone="secondary">{route.departureTime} · {route.pickup}</AppText>
          <AppText size={17} weight="800">→ {route.destination}</AppText>
        </View>

        <GoogleRouteMap
          origin={from}
          destination={to}
          routeCoordinates={selected?.plan.ridePath}
          routeColor={colors.indigo}
          lines={lines}
          markers={markers}
        />

        <View style={styles.explain}>
          <AppIcon name="info" size={16} color={colors.indigo} />
          <AppText size={12} style={styles.explainText}>Жолооч замаа өөрчлөхгүй. Та түүний замын ойрын цэг рүү алхаж суугаад, очих газартаа ойр цэгт буугаад алхана.</AppText>
        </View>

        <View style={styles.summaryRow}>
          <AppText size={17} weight="800">{matches.length ? `${matches.length} тохирох жолооч` : 'Тохирох жолооч'}</AppText>
          <AppText size={12} tone="secondary">{live ? 'Шууд шинэчлэгдэнэ' : 'Демо өгөгдөл'}</AppText>
        </View>

        {query.isPending ? <LoadingState label="Таны чиглэлд явах жолооч хайж байна…" /> : null}
        {query.isError ? <ErrorState title="Жолооч хайж чадсангүй" description={query.error.message} actionLabel="Дахин оролдох" onAction={() => query.refetch()} /> : null}
        {!query.isPending && !query.isError && matches.length === 0 ? (
          <EmptyState
            title="Таны чиглэлд явах жолооч алга"
            description={`Таны байрнаас ${MAX_WALK_METERS / 1000} км-ийн дотор өнгөрч, очих газрын тань ойгуур мөн тэр чиглэлд явах маршрут одоогоор алга. Шинэ маршрут гармагц энд автоматаар харагдана.${live && userId ? ' Өөрийн нийтэлсэн маршрут энд харагдахгүй: зорчигчийг өөр бүртгэлээр шалгана уу.' : ''}`}
          />
        ) : null}
        {misses.length > 0 ? (
          <View style={styles.misses}>
            <AppText size={13} weight="800">Ойролцоох маршрутууд яагаад тохирохгүй байна</AppText>
            {misses.map((miss) => (
              <View key={miss.driver.id} style={styles.miss}>
                <AppIcon name="info" size={16} color={colors.textSecondary} />
                <View style={styles.grow}>
                  <AppText size={13} weight="700">{miss.driver.name}</AppText>
                  <AppText size={12} tone="secondary">{missText(miss.reason)}</AppText>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.list}>
          {matches.map((match) => (
            <MatchItem key={match.driver.id} match={match} selected={selected?.driver.id === match.driver.id} onPress={() => setSelectedId(match.driver.id)} />
          ))}
        </View>
      </ScrollView>

      {selected ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>
          <LimeButton
            title={sending ? 'Илгээж байна…' : live && !userId ? 'Нэвтэрч хүсэлт илгээх' : `${selected.driver.name} руу хүсэлт илгээх · ${formatMnt(selected.fareMnt)}`}
            disabled={sending}
            onPress={request}
          />
          {bookingError ? <AppText size={12} style={[styles.center, styles.error]}>{bookingError}</AppText> : null}
          <AppText size={11} tone="secondary" style={styles.center}>{live ? 'Жолооч зөвшөөрсний дараа суух цэг рүүгээ алхаарай' : 'Захиалга бодитоор үүсэхгүй · Демо горим'}</AppText>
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
  routeCard: { gap: spacing.xs, padding: 14, borderRadius: radii.lg, backgroundColor: colors.surfaceMuted },
  explain: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: 12, borderRadius: radii.md, backgroundColor: colors.indigoSoft },
  explainText: { flex: 1, color: colors.indigo, lineHeight: 17 },
  summaryRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: spacing.xs },
  list: { gap: spacing.md },
  grow: { flex: 1 },
  misses: { gap: spacing.sm, padding: 14, borderRadius: radii.lg, backgroundColor: colors.surfaceMuted },
  miss: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 6, paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
});
