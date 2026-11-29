import { calculatePassengerFare } from '@domain/engines/pricing';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { useState } from 'react';
import { z } from 'zod';

import { GoogleRouteMap } from '@/components/maps/GoogleRouteMap';
import { PlaceSearchField } from '@/components/maps/PlaceSearchField';
import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { BottomNav } from '@/components/ui/BottomNav';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { demoFare, demoPassenger, demoRoute } from '@/features/demo/fixtures';
import { useDemoStore } from '@/features/demo/store';
import { computeGoogleRoute, hasGoogleMapsApiKey } from '@/features/maps/google-maps-service';
import type { PlaceSuggestion } from '@/features/maps/types';
import { colors, radii, shadows, spacing } from '@/theme/tokens';

const searchSchema = z.object({
  pickup: z.string().trim().min(3, 'Авах газраа оруулна уу.'),
  destination: z.string().trim().min(3, 'Очих газраа оруулна уу.'),
  departureTime: z.string().regex(/^\d{2}:\d{2}$/, 'Цагаа сонгоно уу.'),
});

type SearchForm = z.infer<typeof searchSchema>;
const timeOptions = ['Одоо', '09:40', '10:10'] as const;

export default function HomeScreen() {
  const initialRoute = useDemoStore.getState();
  const setRoute = useDemoStore((state) => state.setRoute);
  const womenOnly = useDemoStore((state) => state.womenOnly);
  const setWomenOnly = useDemoStore((state) => state.setWomenOnly);
  const [pickupPlace, setPickupPlace] = useState<PlaceSuggestion | null>(initialRoute.pickupPlace);
  const [destinationPlace, setDestinationPlace] = useState<PlaceSuggestion | null>(initialRoute.destinationPlace);
  const [locationError, setLocationError] = useState<string | null>(null);
  const { control, handleSubmit, setError, setValue, formState: { errors, isSubmitting } } = useForm<SearchForm>({
    defaultValues: {
      pickup: initialRoute.pickupPlace ? initialRoute.pickup : '',
      destination: initialRoute.destinationPlace ? initialRoute.destination : '',
      departureTime: initialRoute.departureTime,
    },
  });
  const departureTime = useWatch({ control, name: 'departureTime' });
  const routeQuery = useQuery({
    queryKey: ['google-route', pickupPlace?.location, destinationPlace?.location],
    queryFn: () => {
      if (!pickupPlace || !destinationPlace) throw new Error('Байршлуудаа сонгоно уу.');
      return computeGoogleRoute(pickupPlace.location, destinationPlace.location);
    },
    enabled: Boolean(pickupPlace && destinationPlace && hasGoogleMapsApiKey()),
    retry: false,
  });
  const estimatedFare = routeQuery.data
    ? calculatePassengerFare({ passengerCount: 2, sharedDistanceKm: routeQuery.data.distanceKm, additionalDetourKm: 0.8 })
    : demoFare;

  function submit(values: SearchForm) {
    const parsed = searchSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'pickup' || field === 'destination' || field === 'departureTime') {
          setError(field, { message: issue.message });
        }
      }
      return;
    }
    if (!pickupPlace || !destinationPlace) {
      setLocationError('Хайлтын үр дүнгээс эхлэх болон очих газраа сонгоно уу.');
      return;
    }
    if (!routeQuery.data) {
      setLocationError(routeQuery.error instanceof Error ? routeQuery.error.message : 'Маршрутын зайг тооцоолж дуусаагүй байна.');
      return;
    }
    setRoute(parsed.data.pickup, parsed.data.destination, parsed.data.departureTime, pickupPlace, destinationPlace, routeQuery.data);
    router.push('/passenger/matches');
  }

  return (
    <View style={styles.page}>
      <ScreenContainer>
        <ScreenHeader eyebrow={`Сайн байна уу, ${demoPassenger.name}`} title="Хаашаа явах вэ?" />
        <View style={styles.mapWrap}>
          <GoogleRouteMap
            compact
            origin={pickupPlace?.location}
            destination={destinationPlace?.location}
            routeCoordinates={routeQuery.data?.coordinates}
            encodedPolyline={routeQuery.data?.encodedPolyline}
          />
          <View style={styles.mapPill}><AppText size={10} weight="800">Google Maps · Улаанбаатар</AppText></View>
        </View>

        <View style={styles.section}>
          <Controller
            control={control}
            name="pickup"
            render={({ field: pickupField }) => (
              <Controller
                control={control}
                name="destination"
                render={({ field: destinationField }) => (
                  <View style={styles.searchCard}>
                    <View style={styles.searchTop}>
                      <PlaceSearchField
                        label="Эхлэх газар"
                        placeholder="Жишээ: МУИС, Сүхбаатарын талбай"
                        value={pickupField.value}
                        markerColor={colors.primary}
                        allowCurrentLocation
                        error={errors.pickup?.message}
                        onChangeText={(text) => { pickupField.onChange(text); setPickupPlace(null); setLocationError(null); }}
                        onSelect={(place) => { pickupField.onChange(place.name); setPickupPlace(place); setLocationError(null); }}
                      />
                    </View>
                    <PlaceSearchField
                      label="Очих газар"
                      placeholder="Очих газар, хаягаа хайх"
                      value={destinationField.value}
                      markerColor={colors.accent}
                      error={errors.destination?.message}
                      onChangeText={(text) => { destinationField.onChange(text); setDestinationPlace(null); setLocationError(null); }}
                      onSelect={(place) => { destinationField.onChange(place.name); setDestinationPlace(place); setLocationError(null); }}
                    />
                  </View>
                )}
              />
            )}
          />
        </View>
        {!hasGoogleMapsApiKey() ? (
          <View style={styles.mapsWarning}>
            <AppText weight="900">Google Maps тохиргоо шаардлагатай</AppText>
            <AppText size={11} tone="secondary">`.env` файлд EXPO_PUBLIC_GOOGLE_MAPS_API_KEY нэмээд Expo-г дахин асаана уу.</AppText>
          </View>
        ) : null}

        <View style={styles.timeRow}>
          {timeOptions.map((time) => {
            const value = time === 'Одоо' ? demoRoute.departureTime : time;
            const selected = departureTime === value;
            return (
              <Pressable
                key={time}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setValue('departureTime', value, { shouldValidate: true })}
                style={[styles.timeChip, selected && styles.timeChipSelected]}>
                <AppText size={12} weight="800" tone={selected ? 'inverse' : 'primary'}>{time}</AppText>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.preference}>
          <View style={styles.grow}>
            <AppText weight="800">Зөвхөн эмэгтэй жолооч</AppText>
            <AppText size={11} tone="secondary">Тохирох жолооч байвал эхэнд харуулна</AppText>
          </View>
          <Switch
            accessibilityLabel="Зөвхөн эмэгтэй жолооч"
            value={womenOnly}
            onValueChange={setWomenOnly}
            trackColor={{ false: colors.border, true: colors.mintStrong }}
            thumbColor={womenOnly ? colors.primary : colors.surface}
          />
        </View>

        <View style={styles.fareCard}>
          <View>
            <AppText size={11} tone="secondary">Бодит авто замын зай</AppText>
            <AppText size={26} weight="900">{routeQuery.data ? `${routeQuery.data.distanceKm.toFixed(1)} км` : '—'}</AppText>
            <AppText size={11} tone="secondary">{routeQuery.data ? `Ойролцоогоор ${routeQuery.data.durationMinutes} минут` : 'Байршлуудаа сонгоно уу'}</AppText>
          </View>
          <View style={styles.savings}>
            <AppText size={11} tone="secondary">Тооцоолсон хөлс</AppText>
            <AppText weight="900" style={styles.green}>{routeQuery.data ? `${estimatedFare.farePerPassenger.toLocaleString('mn-MN')}₮` : '—'}</AppText>
          </View>
        </View>

        {routeQuery.isError ? <AppText size={12} style={styles.error}>{routeQuery.error.message}</AppText> : null}
        {locationError ? <AppText size={12} style={styles.error}>{locationError}</AppText> : null}
        <AppButton
          title={!hasGoogleMapsApiKey() ? 'Google Maps API түлхүүр шаардлагатай' : routeQuery.data ? 'Жолооч хайх' : 'Байршлуудаа сонгоно уу'}
          disabled={!hasGoogleMapsApiKey() || !routeQuery.data}
          loading={isSubmitting || routeQuery.isFetching}
          onPress={handleSubmit(submit)}
        />
        <AppText style={styles.disclaimer} size={11} tone="secondary">Демо горим · Бодит захиалга, төлбөр үүсэхгүй</AppText>
      </ScreenContainer>
      <BottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  mapWrap: { position: 'relative' },
  mapPill: { position: 'absolute', top: spacing.md, left: spacing.md, backgroundColor: colors.surface, borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: 7 },
  section: { marginTop: spacing.md, zIndex: 20, ...shadows.card },
  searchCard: { gap: spacing.md, padding: spacing.md, borderRadius: radii.lg, backgroundColor: colors.surface },
  searchTop: { zIndex: 40 },
  mapsWarning: { padding: spacing.md, borderRadius: radii.lg, backgroundColor: colors.warningSoft, marginTop: spacing.sm },
  timeRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  timeChip: { minHeight: 40, minWidth: 72, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  timeChipSelected: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
  grow: { flex: 1 },
  preference: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surfaceMuted, borderRadius: radii.lg, padding: spacing.md, marginTop: spacing.sm },
  fareCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.mint, borderRadius: radii.lg, padding: spacing.lg, marginVertical: spacing.md },
  savings: { alignItems: 'flex-end' },
  green: { color: colors.primary },
  error: { color: colors.danger, textAlign: 'center', marginBottom: spacing.sm },
  disclaimer: { textAlign: 'center', marginTop: spacing.md },
});
