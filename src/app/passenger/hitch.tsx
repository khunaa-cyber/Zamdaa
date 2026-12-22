import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoogleRouteMap, type MapMarkerSpec } from '@/components/maps/GoogleRouteMap';
import { LimeButton, OfferCard, TopBar } from '@/components/passenger/PassengerUI';
import { AppText } from '@/components/ui/AppText';
import { calculateDemoFare } from '@/features/demo/selectors';
import { useDemoStore } from '@/features/demo/store';
import { demoCurrentPlace, hitchOffers, type HitchOffer } from '@/features/passenger/fixtures';
import { departureTimeFor } from '@/features/passenger/selectors';
import { formatMnt } from '@/features/ui/format';
import { colors, radii, spacing } from '@/theme/tokens';
import { DemoOnly } from '@/components/ui/DemoOnly';

type SortKey = 'near' | 'soon' | 'cheap';

type PricedOffer = HitchOffer & { fareMnt: number };

const sorts: readonly { key: SortKey; label: string; compare: (a: PricedOffer, b: PricedOffer) => number }[] = [
  { key: 'near', label: 'Ойр', compare: (a, b) => a.walkMeters - b.walkMeters },
  { key: 'soon', label: 'Удахгүй', compare: (a, b) => a.driver.arrivalMinutes - b.driver.arrivalMinutes },
  { key: 'cheap', label: 'Хямд', compare: (a, b) => a.fareMnt - b.fareMnt },
];

/** Made-up drivers only: guests in demo mode see it, signed-in users get an honest empty screen. */
export default function HitchScreen() {
  return <DemoOnly title="Дайгдах аялал"><HitchScreenContent /></DemoOnly>;
}

function HitchScreenContent() {
  const insets = useSafeAreaInsets();
  const pickupPlace = useDemoStore((state) => state.pickupPlace);
  const setRoute = useDemoStore((state) => state.setRoute);
  const resetTrip = useDemoStore((state) => state.resetTrip);
  const selectDriver = useDemoStore((state) => state.selectDriver);
  const setBookingStatus = useDemoStore((state) => state.setBookingStatus);

  const [sort, setSort] = useState<SortKey>('near');
  const [selectedId, setSelectedId] = useState<string | null>(hitchOffers[0]?.id ?? null);

  const priced = useMemo<PricedOffer[]>(
    () => hitchOffers.map((offer) => ({
      ...offer,
      fareMnt: calculateDemoFare(offer.driver.sharedDistanceKm, offer.driver.additionalDetourKm).farePerPassenger,
    })),
    [],
  );
  const offers = useMemo(() => {
    const compare = sorts.find((item) => item.key === sort)?.compare ?? sorts[0].compare;
    return [...priced].sort(compare);
  }, [priced, sort]);
  const selected = priced.find((offer) => offer.id === selectedId) ?? null;
  const here = pickupPlace ?? demoCurrentPlace;

  const markers = useMemo<MapMarkerSpec[]>(
    () => [
      { id: 'me', coordinate: here.location, title: 'Та энд байна', color: colors.indigoBright, variant: 'dot' },
      ...priced.map((offer) => ({
        id: offer.id,
        coordinate: offer.carLocation,
        title: `→ ${offer.destination.name} · ${formatMnt(offer.fareMnt)}`,
        color: offer.id === selectedId ? colors.ink : colors.indigo,
        glyph: `→ ${offer.destination.name}`,
        variant: 'label' as const,
        onPress: () => setSelectedId(offer.id),
      })),
    ],
    [here.location, priced, selectedId],
  );

  function book() {
    if (!selected) return;
    resetTrip();
    setRoute(here.name, selected.destination.name, departureTimeFor('Одоо'), here, selected.destination, null);
    selectDriver(selected.driver);
    setBookingStatus('DRIVER_ARRIVING');
    router.push('/passenger/active');
  }

  return (
    <View style={styles.page}>
      <TopBar title="Дайгдах аялал" />

      <View style={styles.map}>
        <GoogleRouteMap fill markers={markers} />
      </View>

      <View style={styles.toolbar}>
        <AppText size={17} weight="800" style={styles.grow}>{offers.length} санал</AppText>
        {sorts.map((item) => {
          const active = item.key === sort;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              hitSlop={{ top: 6, bottom: 6 }}
              onPress={() => setSort(item.key)}
              style={[styles.sort, active && styles.sortActive]}>
              <AppText size={13} weight={active ? '800' : '500'} style={active && styles.indigo}>{item.label}</AppText>
            </Pressable>
          );
        })}
      </View>

      <ScrollView style={styles.grow} contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + (selected ? 104 : spacing.xxl) }]}>
        {offers.map((offer) => (
          <OfferCard
            key={offer.id}
            selected={offer.id === selectedId}
            onPress={() => setSelectedId(offer.id === selectedId ? null : offer.id)}
            offer={{
              destination: offer.destination.name,
              priceMnt: offer.fareMnt,
              departsInMin: offer.driver.arrivalMinutes,
              walkMeters: offer.walkMeters,
              seatsLeft: offer.driver.availableSeats,
              driverName: offer.driver.name,
              rating: offer.driver.rating,
              vehicle: offer.driver.vehicle,
            }}
          />
        ))}
        <AppText size={11} tone="secondary" style={styles.center}>Демо санал · Захиалга бодитоор үүсэхгүй</AppText>
      </ScrollView>

      {selected ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
          <LimeButton title={`Суудал захиалах · ${formatMnt(selected.fareMnt)}`} onPress={book} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  indigo: { color: colors.indigo },
  map: { height: 250 },

  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.md, marginTop: -radii.xl, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, backgroundColor: colors.surface },
  sort: { minHeight: 36, paddingHorizontal: 14, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  sortActive: { borderColor: colors.indigoBright, backgroundColor: colors.indigoSoft },

  list: { paddingHorizontal: spacing.lg, gap: spacing.md },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
});
