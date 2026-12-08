import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { GoogleRouteMap } from '@/components/maps/GoogleRouteMap';
import { RouteSearchCard } from '@/components/maps/RouteSearchCard';
import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { BottomNav } from '@/components/ui/BottomNav';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { demoRoute } from '@/features/demo/fixtures';
import { useDemoStore } from '@/features/demo/store';
import { hasGoogleMapsApiKey } from '@/features/maps/google-maps-service';
import type { PlaceSuggestion } from '@/features/maps/types';
import { useGoogleRoute } from '@/features/maps/use-google-route';
import { colors, radii, spacing } from '@/theme/tokens';

const routeSchema = z.object({ from: z.string().min(3), to: z.string().min(3), seats: z.number().int().min(1).max(4), maxDetourKm: z.number().min(0).max(5) });
type RouteForm = z.infer<typeof routeSchema>;

export default function PublishRouteScreen() {
  const setRoute = useDemoStore((state) => state.setRoute);
  const [pickupPlace, setPickupPlace] = useState<PlaceSuggestion | null>(null);
  const [destinationPlace, setDestinationPlace] = useState<PlaceSuggestion | null>(null);
  const routeQuery = useGoogleRoute(pickupPlace, destinationPlace);
  const { control, handleSubmit, setValue, formState: { errors } } = useForm<RouteForm>({ defaultValues: { from: hasGoogleMapsApiKey() ? '' : '3-р хороолол, 14-р байр', to: hasGoogleMapsApiKey() ? '' : 'Шангри-Ла төв', seats: 3, maxDetourKm: 1.5 } });
  const seats = useWatch({ control, name: 'seats' });
  const maxDetourKm = useWatch({ control, name: 'maxDetourKm' });

  function publish(values: RouteForm) {
    const parsed = routeSchema.safeParse(values);
    if (!parsed.success) return;
    setRoute(parsed.data.from, parsed.data.to, demoRoute.departureTime, pickupPlace, destinationPlace, routeQuery.data ?? null);
    router.push('/driver/request');
  }

  return (
    <View style={styles.page}>
      <ScreenContainer>
        <ScreenHeader eyebrow="Жолоочийн горим" title="Маршрут нийтлэх" />
        <View style={styles.search}><Controller control={control} name="from" rules={{ minLength: { value: 3, message: 'Эхлэх газраа оруулна уу.' }, required: 'Эхлэх газраа оруулна уу.' }} render={({ field: fromField }) => (
          <Controller control={control} name="to" rules={{ minLength: { value: 3, message: 'Очих газраа оруулна уу.' }, required: 'Очих газраа оруулна уу.' }} render={({ field: toField }) => (
            <RouteSearchCard pickup={fromField.value} destination={toField.value} onPickupChange={fromField.onChange} onDestinationChange={toField.onChange} onPickupPlaceChange={setPickupPlace} onDestinationPlaceChange={setDestinationPlace} pickupError={errors.from?.message} destinationError={errors.to?.message} />
          )} />
        )} /></View>
        <View style={styles.optionsCard}>
          <AppText weight="900">Суудлын тоо</AppText>
          <View style={styles.stepper}>{[1, 2, 3, 4].map((value) => <Pressable key={value} onPress={() => setValue('seats', value)} style={[styles.step, seats === value && styles.stepActive]}><AppText weight="900" tone={seats === value ? 'inverse' : 'primary'}>{value}</AppText></Pressable>)}</View>
          <View style={styles.divider} />
          <AppText weight="900">Зөвшөөрөх тойруу зам</AppText>
          <View style={styles.stepper}>{[0.5, 1.5, 3].map((value) => <Pressable key={value} onPress={() => setValue('maxDetourKm', value)} style={[styles.detour, maxDetourKm === value && styles.stepActive]}><AppText size={12} weight="800" tone={maxDetourKm === value ? 'inverse' : 'primary'}>{value} км</AppText></Pressable>)}</View>
        </View>
        <View style={styles.map}>
          <GoogleRouteMap
            compact
            origin={pickupPlace?.location}
            destination={destinationPlace?.location}
            routeCoordinates={routeQuery.data?.coordinates}
          />
        </View>
        {routeQuery.data ? <AppText size={12} weight="800" style={styles.routeMetric}>{routeQuery.data.distanceKm.toFixed(1)} км · ойролцоогоор {routeQuery.data.durationMinutes} мин</AppText> : null}
        {routeQuery.isError ? <AppText size={12} style={styles.error}>{routeQuery.error.message}</AppText> : null}
        <View style={styles.estimate}>
          <View><AppText size={11} tone="secondary">Тооцоолсон зардал</AppText><AppText size={21} weight="900">6,600₮</AppText></View>
          <View style={styles.right}><AppText size={11} tone="secondary">Нөхөх боломж</AppText><AppText size={21} weight="900" style={styles.green}>68%</AppText></View>
        </View>
        <AppButton title="Маршрут нийтлэх" loading={routeQuery.isFetching} onPress={handleSubmit(publish)} />
        <AppText size={11} tone="secondary" style={styles.center}>Демо маршрут · Бусад төхөөрөмжтэй синк хийхгүй</AppText>
      </ScreenContainer>
      <BottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  optionsCard: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, marginTop: spacing.md, gap: spacing.md },
  stepper: { flexDirection: 'row', gap: spacing.sm },
  step: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border },
  detour: { minWidth: 72, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border },
  stepActive: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
  divider: { height: 1, backgroundColor: colors.border },
  search: { zIndex: 20 },
  routeMetric: { color: colors.primary, marginTop: spacing.sm },
  error: { color: colors.danger, marginTop: spacing.sm },
  map: { marginTop: spacing.md },
  estimate: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.mint, borderRadius: radii.lg, padding: spacing.lg, marginVertical: spacing.md },
  right: { alignItems: 'flex-end' },
  green: { color: colors.primary },
  center: { textAlign: 'center', marginTop: spacing.sm },
});
