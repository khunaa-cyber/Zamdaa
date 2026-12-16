import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { GoogleRouteMap } from '@/components/maps/GoogleRouteMap';
import { Chip, CircleButton, LimeButton, Sheet, TopBar } from '@/components/passenger/PassengerUI';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { calculateDemoFare } from '@/features/demo/selectors';
import { isSupabaseConfigured } from '@/features/database/supabase';
import { useDemoStore } from '@/features/demo/store';
import { useDeviceLocationStore } from '@/features/maps/device-location';
import { getCurrentPlace } from '@/features/maps/google-maps-service';
import { autocompletePlaces, formatDistance, newSessionToken, resolvePrediction, type PlacePrediction } from '@/features/maps/place-autocomplete';
import type { GeoPoint, PlaceSuggestion } from '@/features/maps/types';
import { useGoogleRoute } from '@/features/maps/use-google-route';
import { demoCurrentPlace, departureOptions, popularPlaces, savedPlaces } from '@/features/passenger/fixtures';
import { departureTimeFor, placeFromPoint } from '@/features/passenger/selectors';
import { showNotice } from '@/features/ui/dialogs';
import { formatMnt } from '@/features/ui/format';
import { colors, radii, shadows, spacing } from '@/theme/tokens';

type Field = 'destination' | 'pickup';

// "Гэр" and "Ажил" are sample addresses, so real users get well-known places instead.
const shortcuts = isSupabaseConfigured ? popularPlaces : savedPlaces;

export default function DestinationScreen() {
  const params = useLocalSearchParams<{ field?: string }>();
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  const initial = useDemoStore.getState();
  const setRoute = useDemoStore((state) => state.setRoute);
  const resetTrip = useDemoStore((state) => state.resetTrip);
  const womenOnly = useDemoStore((state) => state.womenOnly);
  const setWomenOnly = useDemoStore((state) => state.setWomenOnly);

  const [field, setField] = useState<Field>(params.field === 'pickup' ? 'pickup' : 'destination');
  const [chosenPickup, setPickup] = useState<PlaceSuggestion | null>(initial.pickupPlace ?? (isSupabaseConfigured ? null : demoCurrentPlace));
  // The home screen may still be waiting for GPS when this screen opens.
  const locatedPickup = useDemoStore((state) => state.pickupPlace);
  const pickup = chosenPickup ?? locatedPickup;
  const [destination, setDestination] = useState<PlaceSuggestion | null>(initial.destinationPlace);
  const [note, setNote] = useState('');
  const [fixedPrice, setFixedPrice] = useState(false);
  const [timeIndex, setTimeIndex] = useState(0);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlacePrediction[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const session = useRef(newSessionToken());
  const near = useDeviceLocationStore((state) => state.point);
  const nearRef = useRef(near);
  useEffect(() => {
    nearRef.current = near;
  }, [near]);

  const routeQuery = useGoogleRoute(pickup, destination);

  // Suggestions start at the first letter, like the Google Maps search box (offline list without a key).
  useEffect(() => {
    const text = query.trim();
    if (!text) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      autocompletePlaces(text, { sessionToken: session.current, near: nearRef.current, signal: controller.signal })
        .then((result) => {
          setResults(result.predictions);
          setSearchError(result.error);
          setSearching(false);
        })
        .catch((cause: unknown) => {
          if (cause instanceof Error && cause.name === 'AbortError') return;
          setSearchError(cause instanceof Error ? cause.message : 'Байршил хайж чадсангүй.');
          setSearching(false);
        });
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  const shownResults = query.trim() ? results : [];

  async function choose(prediction: PlacePrediction) {
    setSearching(true);
    try {
      assign(await resolvePrediction(prediction, session.current));
      session.current = newSessionToken();
    } catch (cause) {
      setSearchError(cause instanceof Error ? cause.message : 'Газрын мэдээлэл авч чадсангүй.');
    } finally {
      setSearching(false);
    }
  }

  function assign(place: PlaceSuggestion) {
    if (field === 'destination') {
      setDestination(place);
      if (!pickup) setField('pickup');
    } else {
      setPickup(place);
      if (!destination) setField('destination');
    }
    setQuery('');
    setResults([]);
  }

  function onQueryChange(text: string) {
    setQuery(text);
    if (!text.trim()) {
      setResults([]);
      setSearchError(null);
    }
  }

  function onPressMap(point: GeoPoint) {
    assign(placeFromPoint(point));
  }

  function swap() {
    setPickup(destination);
    setDestination(pickup);
  }

  async function locate() {
    setLocating(true);
    try {
      setPickup(await getCurrentPlace());
    } catch {
      if (isSupabaseConfigured) void showNotice('Байршил тогтоогдсонгүй', 'Байршлын зөвшөөрөл өгөх, эсвэл авах цэгээ хайж, газрын зураг дээр дарж сонгоно уу.');
      else setPickup(demoCurrentPlace);
    } finally {
      setLocating(false);
    }
  }

  const departureLabel = departureOptions[timeIndex];
  const fare = useMemo(() => (routeQuery.data ? calculateDemoFare(routeQuery.data.distanceKm).farePerPassenger : null), [routeQuery.data]);

  function findDrivers() {
    if (!pickup || !destination || !routeQuery.data) return;
    resetTrip();
    setRoute(pickup.name, destination.name, departureTimeFor(departureLabel), pickup, destination, routeQuery.data);
    router.push('/passenger/matches');
  }

  // Until both points are known the button leads to the search field instead of the results.
  function onPressCta() {
    if (pickup && destination) {
      findDrivers();
      return;
    }
    setField(destination ? 'pickup' : 'destination');
    searchRef.current?.focus();
  }

  function clearDestination() {
    setDestination(null);
    setField('destination');
  }

  const cta = !destination ? 'Очих газраа сонгоно уу' : !pickup ? 'Авах цэгээ сонгоно уу' : 'Такси хайх';

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title="Явах газар сонгох" softBack />

      <View style={styles.segment} accessibilityRole="tablist">
        <SegmentButton label="Авах цэг" dotColor={colors.indigo} active={field === 'pickup'} onPress={() => setField('pickup')} />
        <SegmentButton label="Очих цэг" dotColor={colors.danger} active={field === 'destination'} onPress={() => setField('destination')} />
      </View>

      <View style={styles.mapArea}>
        <GoogleRouteMap
          fill
          origin={pickup?.location}
          destination={destination?.location}
          routeCoordinates={routeQuery.data?.coordinates}
          routeColor={colors.indigo}
          onPressMap={onPressMap}
        />

        <View style={styles.searchWrap}>
          <View style={styles.search}>
            <AppIcon name="search" color={colors.textSecondary} />
            <TextInput
              ref={searchRef}
              accessibilityLabel="Хаяг хайх"
              autoCorrect={false}
              value={query}
              onChangeText={onQueryChange}
              placeholder="Хайх эсвэл зурагт дарна уу"
              placeholderTextColor={colors.textSecondary}
              returnKeyType="search"
              onSubmitEditing={() => { if (shownResults[0]) void choose(shownResults[0]); }}
              style={styles.searchInput}
            />
            {searching ? <ActivityIndicator color={colors.indigo} size="small" /> : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Цэгүүдийг солих" hitSlop={8} onPress={swap} style={styles.swap}>
              <AppIcon name="swap" color={colors.textSecondary} />
            </Pressable>
          </View>
          {searchError ? <AppText size={11} style={styles.error}>{searchError}</AppText> : null}
          {shownResults.length > 0 ? (
            <View style={styles.results}>
              {shownResults.map((prediction) => (
                <Pressable key={prediction.placeId} accessibilityRole="button" accessibilityLabel={`${prediction.main}, ${prediction.secondary}`} onPress={() => void choose(prediction)} style={({ pressed }) => [styles.result, pressed && styles.pressed]}>
                  <AppIcon name="pin" color={colors.danger} />
                  <View style={styles.grow}>
                    <AppText weight="800" numberOfLines={1}>{prediction.main}</AppText>
                    {prediction.secondary ? <AppText size={11} tone="secondary" numberOfLines={1}>{prediction.secondary}</AppText> : null}
                  </View>
                  {prediction.distanceMeters !== null ? <AppText size={11} tone="secondary">{formatDistance(prediction.distanceMeters)}</AppText> : null}
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.locate}>
          {locating ? <ActivityIndicator color={colors.indigo} /> : <CircleButton icon="locate" label="Одоогийн байршил" onPress={() => void locate()} />}
        </View>
      </View>

      <Sheet>
        {destination ? (
          <>
            <View style={styles.fields}>
              <PointRow
                dotColor={colors.indigoBright}
                iconBackground={colors.surface}
                label="Авах цэг"
                value={pickup?.name ?? 'Газрын зурагт дарна уу'}
                active={field === 'pickup'}
                onPress={() => setField('pickup')}
              />
              <PointRow
                dotColor={colors.danger}
                iconBackground={colors.dangerSoft}
                label="Очих цэг"
                value={destination.name}
                active={field === 'destination'}
                onPress={() => setField('destination')}
                onClear={clearDestination}
              />
            </View>

            <View style={styles.note}>
              <TextInput
                accessibilityLabel="Авах цэгийн тэмдэглэл"
                value={note}
                onChangeText={setNote}
                placeholder="Авах цэгийн тэмдэглэл (хашаа, заавар…)"
                placeholderTextColor={colors.textSecondary}
                style={styles.noteInput}
              />
            </View>

            <View style={styles.chips}>
              <Chip label="Эмэгтэй жолооч" active={womenOnly} onPress={() => setWomenOnly(!womenOnly)} />
              <Chip label="Тогтмол үнэ" active={fixedPrice} onPress={() => setFixedPrice((value) => !value)} />
              <Chip label={departureLabel} onPress={() => setTimeIndex((index) => (index + 1) % departureOptions.length)} />
            </View>

            {fixedPrice ? (
              <AppText size={12} tone="secondary">
                {fare != null && routeQuery.data
                  ? `Тогтмол үнэ: ${formatMnt(fare)} · ${routeQuery.data.distanceKm.toFixed(1)} км · ~${routeQuery.data.durationMinutes} мин`
                  : 'Тогтмол үнэ замаа сонгосны дараа тооцогдоно.'}
              </AppText>
            ) : null}
          </>
        ) : (
          <>
            <View style={styles.savedHead}>
              <AppText size={14} weight="800">{isSupabaseConfigured ? 'Түгээмэл газрууд' : 'Хадгалсан газрууд'}</AppText>
              <AppText size={13} weight="700" style={styles.indigo}>{shortcuts.length} байршил</AppText>
            </View>
            <View style={styles.saved}>
              {shortcuts.map(({ icon, place }, index) => (
                <Pressable key={place.id} accessibilityRole="button" accessibilityLabel={`${place.name}, ${place.address}`} onPress={() => assign(place)} style={({ pressed }) => [styles.savedRow, index > 0 && styles.savedBorder, pressed && styles.pressed]}>
                  <View style={styles.savedIcon}><AppIcon name={icon} size={18} color={colors.indigoBright} /></View>
                  <View style={styles.grow}>
                    <AppText size={14} weight="800">{place.name}</AppText>
                    <AppText size={12} tone="secondary" numberOfLines={1}>{place.address}</AppText>
                  </View>
                  <AppIcon name="forward" size={18} color={colors.textSecondary} />
                </Pressable>
              ))}
            </View>
          </>
        )}
        {routeQuery.isError ? <AppText size={11} style={styles.error}>{routeQuery.error.message}</AppText> : null}

        <LimeButton title={cta} disabled={Boolean(pickup && destination) && (!routeQuery.data || routeQuery.isFetching)} onPress={onPressCta} />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

function SegmentButton({ label, dotColor, active, onPress }: { label: string; dotColor: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.segmentButton, active && styles.segmentActive]}>
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <AppText size={14} weight={active ? '800' : '500'} tone={active ? 'primary' : 'secondary'}>{label}</AppText>
    </Pressable>
  );
}

type PointRowProps = { dotColor: string; iconBackground: string; label: string; value: string; active: boolean; onPress: () => void; onClear?: () => void };

function PointRow({ dotColor, iconBackground, label, value, active, onPress, onClear }: PointRowProps) {
  return (
    <View style={[styles.pointRow, active && styles.pointRowActive]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} style={styles.pointMain}>
        <View style={[styles.pointIcon, { backgroundColor: iconBackground }]}>
          <View style={[styles.pointDot, { backgroundColor: dotColor }]} />
        </View>
        <View style={styles.grow}>
          <AppText size={11} tone="secondary">{label}</AppText>
          <AppText size={15} weight="800" numberOfLines={1}>{value}</AppText>
        </View>
      </Pressable>
      {onClear ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${label} арилгах`} onPress={onClear} style={styles.clear}>
          <AppIcon name="close" size={18} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  grow: { flex: 1 },
  pressed: { opacity: 0.78 },
  indigo: { color: colors.indigo },
  error: { color: colors.danger },

  segment: { flexDirection: 'row', marginHorizontal: spacing.lg, marginBottom: spacing.sm, padding: spacing.xs, borderRadius: radii.pill, backgroundColor: colors.chipMuted },
  segmentButton: { flex: 1, minHeight: 40, borderRadius: radii.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  segmentActive: { backgroundColor: colors.surface, ...shadows.card },
  dot: { width: 7, height: 7, borderRadius: 4 },

  mapArea: { flex: 1 },
  searchWrap: { position: 'absolute', top: spacing.md, left: spacing.lg, right: spacing.lg, gap: 6 },
  search: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.md, paddingRight: 6, borderRadius: radii.pill, backgroundColor: colors.surface, ...shadows.card },
  searchInput: { flex: 1, paddingVertical: spacing.md, color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  swap: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  results: { borderRadius: radii.md, backgroundColor: colors.surface, ...shadows.card },
  result: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  locate: { position: 'absolute', right: spacing.lg, bottom: radii.xl + spacing.md, width: 44, height: 44, justifyContent: 'center' },

  fields: { gap: spacing.sm },
  pointRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: 10, borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.transparent, backgroundColor: colors.surfaceMuted },
  pointRowActive: { borderColor: colors.indigoLine, backgroundColor: colors.surface },
  pointMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  pointIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  pointDot: { width: 12, height: 12, borderRadius: 6 },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },

  savedHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  saved: { borderRadius: radii.lg, borderWidth: 1.5, borderColor: colors.border },
  savedRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md },
  savedBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  savedIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.indigoSoft },

  note: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing.md, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
  noteInput: { flex: 1, paddingVertical: spacing.sm, color: colors.textPrimary, fontSize: 14 },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
