import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoogleRouteMap, type MapMarkerSpec } from '@/components/maps/GoogleRouteMap';
import { Chip, CircleButton, LimeButton, Logo, Sheet } from '@/components/passenger/PassengerUI';
import { TripFields, TripPreview, TripSuggestions } from '@/components/passenger/TripPlanner';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { useDemoStore } from '@/features/demo/store';
import { isSupabaseConfigured } from '@/features/database/supabase';
import { getCurrentPlace } from '@/features/maps/google-maps-service';
import type { GeoPoint } from '@/features/maps/types';
import { useNotifications } from '@/features/notifications/use-notifications';
import { demoCurrentPlace, departureOptions, popularPlaces, savedPlaces } from '@/features/passenger/fixtures';
import { departureTimeFor, placeFromPoint } from '@/features/passenger/selectors';
import { useActiveBooking } from '@/features/passenger/use-booking';
import { useTripSearch } from '@/features/passenger/use-trip-search';
import { showNotice } from '@/features/ui/dialogs';
import { colors, radii, spacing } from '@/theme/tokens';

// "Гэр" and "Ажил" are sample addresses, so real users get well-known places instead.
const shortcuts = isSupabaseConfigured ? popularPlaces : savedPlaces;

/** The keyboard leaves little room, so the sheet keeps only the fields, the fare and the suggestions. */
function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const pickupPlace = useDemoStore((state) => state.pickupPlace);
  const setPickupPlace = useDemoStore((state) => state.setPickupPlace);
  const setRoute = useDemoStore((state) => state.setRoute);
  const resetTrip = useDemoStore((state) => state.resetTrip);
  const womenOnly = useDemoStore((state) => state.womenOnly);
  const setWomenOnly = useDemoStore((state) => state.setWomenOnly);
  const search = useTripSearch();
  const { trip, route } = search;
  const keyboardOpen = useKeyboardOpen();
  const [timeIndex, setTimeIndex] = useState(0);
  const [locating, setLocating] = useState(false);
  const activeBooking = useActiveBooking().data;
  const unread = useNotifications().data?.filter((item) => !item.read).length ?? 0;
  const [locationFailed, setLocationFailed] = useState(false);
  // Only a map centre until the passenger's own position is known.
  const here = pickupPlace ?? demoCurrentPlace;
  const pickupPlaceholder = pickupPlace ? pickupPlace.name : locationFailed ? 'Авах цэгээ бичнэ үү' : 'Байршил тогтоож байна…';

  useEffect(() => {
    if (pickupPlace) return undefined;
    let active = true;
    getCurrentPlace()
      .then((place) => { if (active) setPickupPlace(place); })
      .catch(() => {
        if (!active) return;
        setLocationFailed(true);
        // A real booking needs the passenger's own point; the demo place only stands in without a backend.
        if (!isSupabaseConfigured) setPickupPlace(demoCurrentPlace);
      });
    return () => { active = false; };
  }, [pickupPlace, setPickupPlace]);

  const markers = useMemo<MapMarkerSpec[]>(
    () => (trip.pickup || trip.destination ? [] : [{ id: 'me', coordinate: here.location, title: 'Улаанбаатар', color: colors.indigo, variant: 'dot' }]),
    [here.location, trip.destination, trip.pickup],
  );

  async function locate() {
    setLocating(true);
    try {
      search.confirm('pickup', await getCurrentPlace());
    } catch {
      if (isSupabaseConfigured) void showNotice('Байршил тогтоогдсонгүй', 'Байршлын зөвшөөрөл өгөх, эсвэл авах цэгээ бичиж, газрын зураг дээр дарж сонгоно уу.');
      else search.confirm('pickup', demoCurrentPlace);
    } finally {
      setLocating(false);
    }
  }

  function onPressMap(point: GeoPoint) {
    Keyboard.dismiss();
    search.confirm(search.activeField, placeFromPoint(point));
  }

  function findDrivers() {
    if (!trip.pickup || !trip.destination || !route.data) return;
    search.confirmPreview();
    resetTrip();
    setRoute(trip.pickup.name, trip.destination.name, departureTimeFor(departureOptions[timeIndex]), trip.pickup, trip.destination, route.data);
    router.push('/passenger/matches');
  }

  const cta = !trip.destination ? 'Очих газраа бичнэ үү' : !trip.pickup ? 'Авах цэгээ бичнэ үү' : 'Жолооч хайх';

  return (
    <KeyboardAvoidingView style={styles.page} behavior="padding">
      <View style={styles.mapArea}>
        <GoogleRouteMap
          fill
          origin={trip.pickup?.location}
          destination={trip.destination?.location}
          routeCoordinates={route.data?.coordinates}
          routeColor={colors.indigo}
          markers={markers}
          onPressMap={onPressMap}
        />
        {keyboardOpen ? null : <View pointerEvents="box-none" style={[styles.header, { top: insets.top + spacing.sm }]}>
          <Logo />
          <View style={styles.headerActions}>
            <CircleButton icon="bell" label={unread ? `Мэдэгдэл, ${unread} шинэ` : 'Мэдэгдэл'} badge={unread} onPress={() => router.push('/notifications')} />
            <CircleButton icon="person" label="Профайл" onPress={() => router.push('/profile')} />
          </View>
        </View>}
      </View>

      <Sheet>
        {keyboardOpen || trip.destination ? null : <AppText accessibilityRole="header" size={19} weight="800" style={styles.center}>Сайн байна уу, та хаашаа явах вэ?</AppText>}

        {activeBooking && !keyboardOpen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Идэвхтэй захиалга руу очих"
            onPress={() => router.push({ pathname: '/passenger/active', params: { booking: activeBooking.id } })}
            style={({ pressed }) => [styles.active, pressed && styles.pressed]}>
            <View style={styles.grow}>
              <AppText size={15} weight="800">Идэвхтэй захиалга</AppText>
              <AppText size={12} tone="secondary">{activeBooking.route?.driverName ?? 'Жолооч'} · {activeBooking.status === 'REQUESTED' ? 'хариу хүлээж байна' : activeBooking.status === 'ACCEPTED' ? 'зөвшөөрсөн' : 'аялж байна'}</AppText>
            </View>
            <AppIcon name="forward" color={colors.textSecondary} />
          </Pressable>
        ) : null}

        <TripFields search={search} pickupPlaceholder={pickupPlaceholder} onLocate={() => void locate()} locating={locating} />
        <TripPreview search={search} />
        <TripSuggestions search={search} />

        {!search.draft && !trip.destination ? (
          <View style={styles.chips}>
            {shortcuts.map(({ place }) => <Chip key={place.id} label={place.name} onPress={() => { Keyboard.dismiss(); search.confirm('destination', place); }} />)}
          </View>
        ) : null}
        {!search.draft && trip.destination && !keyboardOpen ? (
          <View style={styles.chips}>
            <Chip label="Эмэгтэй жолооч" active={womenOnly} onPress={() => setWomenOnly(!womenOnly)} />
            <Chip label={`Явах цаг: ${departureOptions[timeIndex]}`} onPress={() => setTimeIndex((index) => (index + 1) % departureOptions.length)} />
          </View>
        ) : null}

        {keyboardOpen ? null : <LimeButton icon="search" title={cta} disabled={!trip.pickup || !trip.destination || !route.data} onPress={findDrivers} />}
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  mapArea: { flex: 1 },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.7 },

  header: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerActions: { flexDirection: 'row', gap: spacing.sm },

  active: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.lg, borderWidth: 1.5, borderColor: colors.indigoLine, backgroundColor: colors.surface },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
