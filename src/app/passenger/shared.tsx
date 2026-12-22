import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { GoogleRouteMap, type MapMarkerSpec } from '@/components/maps/GoogleRouteMap';
import { LimeButton, Sheet, TopBar } from '@/components/passenger/PassengerUI';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { calculateDemoFare } from '@/features/demo/selectors';
import { useDemoStore } from '@/features/demo/store';
import { sharedLine } from '@/features/passenger/fixtures';
import { departureTimeFor, lineDistanceKm } from '@/features/passenger/selectors';
import { formatMnt } from '@/features/ui/format';
import { colors, radii, spacing } from '@/theme/tokens';
import { DemoOnly } from '@/components/ui/DemoOnly';

type Slot = 'from' | 'to';

/** Made-up drivers only: guests in demo mode see it, signed-in users get an honest empty screen. */
export default function SharedRideScreen() {
  return <DemoOnly title="Хамтдаа явах"><SharedRideScreenContent /></DemoOnly>;
}

function SharedRideScreenContent() {
  const setRoute = useDemoStore((state) => state.setRoute);
  const resetTrip = useDemoStore((state) => state.resetTrip);
  const stops = sharedLine.stops;
  const [fromIndex, setFromIndex] = useState(0);
  const [toIndex, setToIndex] = useState(stops.length - 1);
  const [slot, setSlot] = useState<Slot | null>(null);

  const from = stops[fromIndex];
  const to = stops[toIndex];
  const forward = fromIndex < toIndex;
  const segment = useMemo(
    () => stops.slice(Math.min(fromIndex, toIndex), Math.max(fromIndex, toIndex) + 1),
    [fromIndex, stops, toIndex],
  );
  const distanceKm = lineDistanceKm(segment);
  const fare = calculateDemoFare(distanceKm, 0).farePerPassenger;

  const choose = useCallback((index: number) => {
    // A tap on the map without an open field starts a new selection from the pickup stop.
    if (slot === 'to') {
      if (index === fromIndex) return;
      setToIndex(index);
      setSlot(null);
    } else if (index !== toIndex) {
      setFromIndex(index);
      setSlot('to');
    }
  }, [fromIndex, slot, toIndex]);

  const lineCoordinates = useMemo(() => stops.map((stop) => stop.location), [stops]);
  const markers = useMemo<MapMarkerSpec[]>(
    () => stops.map((stop, index) => ({
      id: stop.id,
      coordinate: stop.location,
      title: stop.name,
      color: index === fromIndex ? colors.highlight : index === toIndex ? colors.indigo : colors.surface,
      textColor: index === toIndex ? colors.surface : colors.textPrimary,
      variant: 'label',
      onPress: () => choose(index),
    })),
    [choose, fromIndex, stops, toIndex],
  );

  function search() {
    resetTrip();
    setRoute(from.name, to.name, departureTimeFor('Одоо'), from, to, null);
    router.push('/passenger/matches');
  }

  return (
    <View style={styles.page}>
      <TopBar title="Хамтдаа явах" />

      <View style={styles.mapArea}>
        <GoogleRouteMap fill routeCoordinates={lineCoordinates} routeColor={colors.routeLine} markers={markers} />
      </View>

      <Sheet>
        {slot ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stopChips}>
          {stops.map((stop, index) => {
            const isFrom = index === fromIndex;
            const isTo = index === toIndex;
            return (
              <Pressable
                key={stop.id}
                accessibilityRole="button"
                accessibilityState={{ selected: isFrom || isTo }}
                onPress={() => choose(index)}
                style={[styles.stopChip, isFrom && styles.stopFrom, isTo && styles.stopTo]}>
                <View style={[styles.dot, { backgroundColor: isFrom ? colors.highlight : isTo ? colors.surface : colors.routeLine }]} />
                <AppText size={13} weight={isFrom || isTo ? '800' : '600'} tone={isTo ? 'inverse' : 'primary'}>{stop.name}</AppText>
              </Pressable>
            );
          })}
        </ScrollView> : null}

        <StopRow
          dotColor={colors.highlight}
          label={`Авах буудал · танаас ${sharedLine.walkToFirstStopMeters} м`}
          value={from.name}
          active={slot === 'from'}
          onPress={() => setSlot('from')}
          onClear={() => { setFromIndex(0); setSlot('from'); }}
        />
        <StopRow dotColor={colors.indigo} label="Очих буудал" value={to.name} active={slot === 'to'} onPress={() => setSlot('to')} />
        <View style={styles.divider} />

        <View style={styles.lineRow}>
          <View style={[styles.dot, { backgroundColor: colors.routeLine }]} />
          <AppIcon name="bus" size={18} color={colors.textSecondary} />
          <AppText size={15} weight="600" style={styles.grow}>{sharedLine.name}{forward ? '' : ' (буцах)'}</AppText>
          <AppText size={22} weight="900">{formatMnt(fare)}</AppText>
        </View>
        {slot ? (
          <AppText size={12} tone="secondary">
            {slot === 'from' ? 'Газрын зураг эсвэл дээрх буудлаас авах цэгээ сонгоно уу.' : 'Одоо очих буудлаа сонгоно уу.'} · {distanceKm.toFixed(1)} км
          </AppText>
        ) : null}

        <LimeButton icon="search" title="Хайх" disabled={fromIndex === toIndex} onPress={search} />
      </Sheet>
    </View>
  );
}

type StopRowProps = { dotColor: string; label: string; value: string; active: boolean; onPress: () => void; onClear?: () => void };

function StopRow({ dotColor, label, value, active, onPress, onClear }: StopRowProps) {
  return (
    <View style={[styles.stopRow, active && styles.stopRowActive]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} style={styles.stopMain}>
        <View style={[styles.dot, { backgroundColor: dotColor }]} />
        <View style={styles.grow}>
          <AppText size={12} tone="secondary">{label}</AppText>
          <AppText size={17} weight="800">{value}</AppText>
        </View>
      </Pressable>
      {onClear ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Цэвэрлэх" hitSlop={10} onPress={onClear} style={styles.clear}>
          <AppIcon name="close" size={18} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  grow: { flex: 1 },
  mapArea: { flex: 1 },

  stopChips: { gap: spacing.sm },
  stopChip: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border },
  stopFrom: { backgroundColor: colors.highlight, borderColor: colors.highlight },
  stopTo: { backgroundColor: colors.indigo, borderColor: colors.indigo },

  stopRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: 6, paddingVertical: 6, borderRadius: radii.sm },
  stopRowActive: { backgroundColor: colors.indigoTint },
  stopMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 9, height: 9, borderRadius: 5 },
  divider: { height: 1, backgroundColor: colors.border },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6 },
});
