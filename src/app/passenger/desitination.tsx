import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { GoogleRouteMap } from '@/components/maps/GoogleRouteMap';
import { Chip, LimeButton, Sheet, TopBar } from '@/components/passenger/PassengerUI';
import { AppText } from '@/components/ui/AppText';
import { demoRoute } from '@/features/demo/fixtures';
import { calculateDemoFare } from '@/features/demo/selectors';
import { useDemoStore } from '@/features/demo/store';
import { getCurrentPlace, hasGoogleMapsApiKey, searchGooglePlaces } from '@/features/maps/google-maps-service';
import type { GeoPoint, PlaceSuggestion } from '@/features/maps/types';
import { useGoogleRoute } from '@/features/maps/use-google-route';
import { demoCurrentPlace, demoSearchablePlaces, departureOptions } from '@/features/passenger/fixtures';
import { formatMnt, placeFromPoint } from '@/features/passenger/selectors';
import { colors, radii, shadows, spacing } from '@/theme/tokens';

type Field = 'destination' | 'pickup';

export default function DestinationScreen() {
  const initial = useDemoStore.getState();
  const setRoute = useDemoStore((state) => state.setRoute);
  const womenOnly = useDemoStore((state) => state.womenOnly);
  const setWomenOnly = useDemoStore((state) => state.setWomenOnly);

  const [field, setField] = useState<Field>('destination');
  const [pickup, setPickup] = useState<PlaceSuggestion | null>(initial.pickupPlace ?? demoCurrentPlace);
  const [destination, setDestination] = useState<PlaceSuggestion | null>(initial.destinationPlace);
  const [note, setNote] = useState('');
  const [fixedPrice, setFixedPrice] = useState(false);
  const [timeIndex, setTimeIndex] = useState(0);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const routeQuery = useGoogleRoute(pickup, destination);
  const liveSearch = hasGoogleMapsApiKey();

  useEffect(() => {
    const text = query.trim();
    if (!liveSearch || text.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      setSearchError(null);
      searchGooglePlaces(text, controller.signal)
        .then(setResults)
        .catch((cause: unknown) => {
          if (cause instanceof Error && cause.name === 'AbortError') return;
          setSearchError(cause instanceof Error ? cause.message : 'Байршил хайж чадсангүй.');
        })
        .finally(() => setSearching(false));
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [liveSearch, query]);

  const demoResults = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (liveSearch || needle.length < 2) return [];
    return demoSearchablePlaces.filter((place) => place.name.toLowerCase().includes(needle)).slice(0, 5);
  }, [liveSearch, query]);
  const shownResults = liveSearch ? results : demoResults;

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
    if (text.trim().length < 2) setResults([]);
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
      setPickup(demoCurrentPlace);
    } finally {
      setLocating(false);
    }
  }

  const departureLabel = departureOptions[timeIndex];
  const departureTime = departureLabel === 'Одоо' ? demoRoute.departureTime : departureLabel;
  const fare = useMemo(() => (routeQuery.data ? calculateDemoFare(routeQuery.data.distanceKm).farePerPassenger : null), [routeQuery.data]);

  function findDrivers() {
    if (!pickup || !destination) return;
    setRoute(pickup.name, destination.name, departureTime, pickup, destination, routeQuery.data ?? null);
    router.push('/passenger/matches');
  }

  const cta = !destination ? 'Очих газраа сонгоно уу' : !pickup ? 'Авах цэгээ сонгоно уу' : 'Жолооч хайх';

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title="Явах газар сонгох" />

      <View style={styles.segment} accessibilityRole="tablist">
        <SegmentButton label="Очих цэг" dotColor={colors.danger} active={field === 'destination'} onPress={() => setField('destination')} />
        <SegmentButton label="Авах цэг" dotColor={colors.indigo} active={field === 'pickup'} onPress={() => setField('pickup')} />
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
            <AppText size={16} tone="secondary">⌕</AppText>
            <TextInput
              accessibilityLabel="Хаяг хайх"
              autoCorrect={false}
              value={query}
              onChangeText={onQueryChange}
              placeholder={field === 'destination' ? 'Очих газраа хайна уу' : 'Авах газраа хайна уу'}
              placeholderTextColor={colors.textSecondary}
              returnKeyType="search"
              onSubmitEditing={() => { if (shownResults[0]) assign(shownResults[0]); }}
              style={styles.searchInput}
            />
            {searching ? <ActivityIndicator color={colors.indigo} size="small" /> : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Цэгүүдийг солих" hitSlop={8} onPress={swap} style={styles.swap}>
              <AppText size={16} weight="800">⇄</AppText>
            </Pressable>
          </View>
          {searchError ? <AppText size={11} style={styles.error}>{searchError}</AppText> : null}
          {shownResults.length > 0 ? (
            <View style={styles.results}>
              {shownResults.map((place) => (
                <Pressable key={place.id} accessibilityRole="button" onPress={() => assign(place)} style={({ pressed }) => [styles.result, pressed && styles.pressed]}>
                  <AppText size={15}>📍</AppText>
                  <View style={styles.grow}>
                    <AppText weight="800">{place.name}</AppText>
                    <AppText size={11} tone="secondary" numberOfLines={1}>{place.address}</AppText>
                  </View>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel="Одоогийн байршил" onPress={locate} style={({ pressed }) => [styles.locate, pressed && styles.pressed]}>
          {locating ? <ActivityIndicator color={colors.indigo} /> : <AppText size={20} weight="800" style={styles.indigo}>◎</AppText>}
        </Pressable>
      </View>

      <Sheet>
        <View style={styles.fields}>
          <PointRow
            glyph="📍"
            glyphBackground={colors.dangerSoft}
            label="Очих цэг"
            value={destination?.name ?? 'Газрын зурагт дарна уу'}
            active={field === 'destination'}
            onPress={() => setField('destination')}
          />
          <PointRow
            glyph="◉"
            glyphBackground={colors.indigoSoft}
            label="Авах цэг"
            value={pickup?.name ?? 'Газрын зурагт дарна уу'}
            active={field === 'pickup'}
            onPress={() => setField('pickup')}
            editable
          />
        </View>

        <View style={styles.note}>
          <AppText size={16} tone="secondary">≡</AppText>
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
          <Chip glyph="♀" label="Эмэгтэй жолооч" active={womenOnly} onPress={() => setWomenOnly(!womenOnly)} />
          <Chip glyph="⇄" label="Тогтмол үнэ" active={fixedPrice} onPress={() => setFixedPrice((value) => !value)} />
          <Chip glyph="◷" label={departureLabel} onPress={() => setTimeIndex((index) => (index + 1) % departureOptions.length)} />
        </View>

        {fixedPrice ? (
          <AppText size={12} tone="secondary">
            {fare != null && routeQuery.data
              ? `Тогтмол үнэ: ${formatMnt(fare)} · ${routeQuery.data.distanceKm.toFixed(1)} км · ~${routeQuery.data.durationMinutes} мин`
              : 'Тогтмол үнэ замаа сонгосны дараа тооцогдоно.'}
          </AppText>
        ) : null}
        {routeQuery.isError ? <AppText size={11} style={styles.error}>{routeQuery.error.message}</AppText> : null}

        <LimeButton title={cta} disabled={!pickup || !destination || routeQuery.isFetching} onPress={findDrivers} />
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

type PointRowProps = { glyph: string; glyphBackground: string; label: string; value: string; active: boolean; onPress: () => void; editable?: boolean };

function PointRow({ glyph, glyphBackground, label, value, active, onPress, editable = false }: PointRowProps) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} style={[styles.pointRow, active && styles.pointRowActive]}>
      <View style={[styles.pointIcon, { backgroundColor: glyphBackground }]}>
        <AppText size={14}>{glyph}</AppText>
      </View>
      <View style={styles.grow}>
        <AppText size={11} tone="secondary">{label}</AppText>
        <AppText size={15} weight="800" numberOfLines={1}>{value}</AppText>
      </View>
      {editable ? <AppText size={15} tone="secondary">✎</AppText> : null}
    </Pressable>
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
  search: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.md, paddingRight: 6, borderRadius: radii.md, backgroundColor: colors.surface, ...shadows.card },
  searchInput: { flex: 1, paddingVertical: spacing.md, color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  swap: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chipMuted },
  results: { borderRadius: radii.md, backgroundColor: colors.surface, ...shadows.card },
  result: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  locate: { position: 'absolute', right: spacing.lg, bottom: radii.xl + spacing.md, width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, ...shadows.card },

  fields: { gap: spacing.sm },
  pointRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: 10, borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.transparent, backgroundColor: colors.surfaceMuted },
  pointRowActive: { borderColor: colors.indigoLine, backgroundColor: colors.surface },
  pointIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },

  note: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing.md, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
  noteInput: { flex: 1, paddingVertical: spacing.sm, color: colors.textPrimary, fontSize: 14 },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
