import { useRef, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { calculateDemoFare } from '@/features/demo/selectors';
import { formatDistance, type PlacePrediction } from '@/features/maps/place-autocomplete';
import { roughFare, type TripField } from '@/features/passenger/trip-search';
import type { TripSearch } from '@/features/passenger/use-trip-search';
import { formatMnt } from '@/features/ui/format';
import { colors, radii, spacing } from '@/theme/tokens';
import { plainError } from '@/features/ui/errors';

type FieldsProps = { search: TripSearch; pickupPlaceholder: string; onLocate: () => void; locating: boolean };

/** Pickup and destination text fields; typing in either updates the route and fare in place. */
export function TripFields({ search, pickupPlaceholder, onLocate, locating }: FieldsProps) {
  const canSwap = Boolean(search.trip.pickup && search.trip.destination);
  return (
    <View style={styles.fields}>
      <View style={styles.grow}>
        <TripInput
          search={search}
          field="pickup"
          label="Авах цэг"
          placeholder={pickupPlaceholder}
          action={locating ? <ActivityIndicator color={colors.indigo} size="small" /> : (
            <Pressable accessibilityRole="button" accessibilityLabel="Одоогийн байршил" onPress={onLocate} style={styles.action}>
              <AppIcon name="locate" color={colors.textSecondary} />
            </Pressable>
          )}
        />
        <View style={styles.divider} />
        <TripInput search={search} field="destination" label="Очих цэг" placeholder="Хаашаа явах вэ?" />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Цэгүүдийг солих" accessibilityState={{ disabled: !canSwap }} disabled={!canSwap} onPress={search.swap} style={[styles.action, !canSwap && styles.disabled]}>
        <AppIcon name="swap" color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

function TripInput({ search, field, label, placeholder, action }: { search: TripSearch; field: TripField; label: string; placeholder: string; action?: React.ReactNode }) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const drafting = search.draft?.field === field;
  const value = drafting ? search.draft?.text ?? '' : search.trip[field]?.name ?? '';
  const pickup = field === 'pickup';

  function submit() {
    if (!drafting) return;
    if (search.previewId) search.confirmPreview();
    else if (search.predictions[0]) void search.choose(search.predictions[0]);
  }

  return (
    <View style={styles.field}>
      <View style={[styles.icon, !pickup && styles.destinationIcon]}><View style={[styles.dot, { backgroundColor: pickup ? colors.indigoBright : colors.danger }]} /></View>
      <View style={styles.grow}>
        <AppText size={12} tone="secondary">{label}</AppText>
        <TextInput
          ref={input}
          accessibilityLabel={label}
          autoCorrect={false}
          onChangeText={(text) => search.type(field, text)}
          onFocus={() => search.focus(field)}
          onSubmitEditing={submit}
          placeholder={placeholder}
          placeholderTextColor={colors.textSecondary}
          returnKeyType="search"
          selectTextOnFocus
          style={styles.input}
          value={value}
        />
      </View>
      {drafting && search.searching ? <ActivityIndicator color={colors.indigo} size="small" /> : null}
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${label} арилгах`} onPress={() => { search.clear(field); input.current?.focus(); }} style={styles.action}>
          <AppIcon name="close" size={18} color={colors.textSecondary} />
        </Pressable>
      ) : action}
    </View>
  );
}

/** Fare, distance and time of the trip on the map, including one that is still being typed. */
export function TripPreview({ search }: { search: TripSearch }) {
  const { trip, route } = search;
  if (!trip.pickup || !trip.destination) return null;
  if (route.isError) return <AppText size={12} style={styles.error}>{plainError(route.error.message)}</AppText>;
  if (!route.data) {
    return (
      <View style={styles.preview}>
        <ActivityIndicator color={colors.indigo} size="small" />
        <AppText size={13} tone="secondary">Маршрут, үнэ тооцож байна…</AppText>
      </View>
    );
  }
  const fare = calculateDemoFare(route.data.distanceKm).farePerPassenger;
  return (
    <View style={styles.preview} accessibilityLiveRegion="polite">
      <View style={styles.grow}>
        <AppText size={13} weight="700" numberOfLines={1}>{trip.pickup.name} → {trip.destination.name}</AppText>
        <AppText size={12} tone="secondary">{route.data.distanceKm.toFixed(1)} км · ~{route.data.durationMinutes} мин</AppText>
      </View>
      <View style={styles.price}>
        <AppText size={19} weight="800" style={styles.indigo}>≈{formatMnt(fare)}</AppText>
        <AppText size={11} tone="secondary">Ойролцоо үнэ</AppText>
      </View>
    </View>
  );
}

/** Places matching the typed text; the marked one is already drawn on the map. */
export function TripSuggestions({ search }: { search: TripSearch }) {
  if (search.predictions.length === 0) {
    return search.error ? <AppText size={12} style={styles.error}>{search.error}</AppText> : null;
  }

  function pick(prediction: PlacePrediction) {
    Keyboard.dismiss();
    void search.choose(prediction);
  }

  return (
    <View style={styles.suggestions}>
      {search.error ? <AppText size={12} style={styles.error}>{search.error}</AppText> : null}
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.list}>
        {search.predictions.map((prediction, index) => {
          const fare = search.canPriceSuggestions ? roughFare(prediction.distanceMeters) : null;
          const shown = prediction.placeId === search.previewId;
          return (
            <Pressable
              key={prediction.placeId}
              accessibilityRole="button"
              accessibilityState={{ selected: shown }}
              accessibilityLabel={[prediction.main, prediction.secondary, fare === null ? '' : `ойролцоогоор ${formatMnt(fare)}`].filter(Boolean).join(', ')}
              onPress={() => pick(prediction)}
              style={({ pressed }) => [styles.row, index > 0 && styles.rowBorder, shown && styles.rowShown, pressed && styles.pressed]}>
              <AppIcon name="pin" color={shown ? colors.indigo : colors.danger} />
              <View style={styles.grow}>
                <AppText weight="800" numberOfLines={1}>{prediction.main}</AppText>
                {prediction.secondary ? <AppText size={11} tone="secondary" numberOfLines={1}>{prediction.secondary}</AppText> : null}
              </View>
              <View style={styles.price}>
                {fare !== null ? <AppText size={13} weight="800">≈{formatMnt(fare)}</AppText> : null}
                {prediction.distanceMeters !== null ? <AppText size={11} tone="secondary">{formatDistance(prediction.distanceMeters)}</AppText> : null}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.35 },
  indigo: { color: colors.indigo },
  error: { color: colors.danger },

  fields: { flexDirection: 'row', alignItems: 'center', borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.indigoSoft },
  field: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.md },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  destinationIcon: { backgroundColor: colors.dangerSoft },
  dot: { width: 12, height: 12, borderRadius: 6 },
  input: { minHeight: 44, padding: 0, color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
  action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1, backgroundColor: colors.border },

  preview: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.indigoLine, backgroundColor: colors.surface },
  price: { alignItems: 'flex-end' },

  suggestions: { gap: spacing.xs },
  list: { maxHeight: 168, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border },
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  rowShown: { backgroundColor: colors.indigoSoft },
});
