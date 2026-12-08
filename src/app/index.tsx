import { router } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { z } from 'zod';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { BottomNav } from '@/components/ui/BottomNav';
import { LocationInput } from '@/components/ui/LocationInput';
import { RouteMap } from '@/components/ui/RouteMap';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { demoPassenger, demoRoute } from '@/features/demo/fixtures';
import { useDemoStore } from '@/features/demo/store';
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
  const { control, handleSubmit, setError, setValue, formState: { errors, isSubmitting } } = useForm<SearchForm>({
    defaultValues: {
      pickup: initialRoute.pickup,
      destination: initialRoute.destination,
      departureTime: initialRoute.departureTime,
    },
  });
  const departureTime = useWatch({ control, name: 'departureTime' });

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
    setRoute(parsed.data.pickup, parsed.data.destination, parsed.data.departureTime);
    router.push('/passenger/matches');
  }

  return (
    <View style={styles.page}>
      <ScreenContainer>
        <ScreenHeader eyebrow={`Сайн байна уу, ${demoPassenger.name}`} title="Хаашаа явах вэ?" />
        <View style={styles.mapWrap}>
          <RouteMap compact />
          <View style={styles.mapPill}><AppText size={10} weight="800">Демо зураг · Google API ашиглахгүй</AppText></View>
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
                  <LocationInput
                    pickup={pickupField.value}
                    destination={destinationField.value}
                    pickupError={errors.pickup?.message}
                    destinationError={errors.destination?.message}
                    onPickupChange={pickupField.onChange}
                    onDestinationChange={destinationField.onChange}
                  />
                )}
              />
            )}
          />
        </View>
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
            <AppText weight="800">Зөвхөн эмэгтэйчүүдийн маршрут</AppText>
            <AppText size={11} tone="secondary">Supabase-ийн female only маршрутаар шүүнэ</AppText>
          </View>
          <Switch
            accessibilityLabel="Зөвхөн эмэгтэйчүүдийн маршрут"
            value={womenOnly}
            onValueChange={setWomenOnly}
            trackColor={{ false: colors.border, true: colors.mintStrong }}
            thumbColor={womenOnly ? colors.primary : colors.surface}
          />
        </View>

        <View style={styles.fareCard}>
          <View>
            <AppText size={11} tone="secondary">Өгөгдлийн эх үүсвэр</AppText>
            <AppText size={22} weight="900">Supabase</AppText>
            <AppText size={11} tone="secondary">Published маршрутуудыг шууд уншина</AppText>
          </View>
          <View style={styles.savings}>
            <AppText size={11} tone="secondary">Хөлс ба зай</AppText>
            <AppText weight="900" style={styles.green}>Жолооч сонгоход</AppText>
          </View>
        </View>

        <AppButton
          title="Supabase-аас жолооч хайх"
          loading={isSubmitting}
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
  timeRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  timeChip: { minHeight: 40, minWidth: 72, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  timeChipSelected: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
  grow: { flex: 1 },
  preference: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surfaceMuted, borderRadius: radii.lg, padding: spacing.md, marginTop: spacing.sm },
  fareCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.mint, borderRadius: radii.lg, padding: spacing.lg, marginVertical: spacing.md },
  savings: { alignItems: 'flex-end' },
  green: { color: colors.primary },
  disclaimer: { textAlign: 'center', marginTop: spacing.md },
});
