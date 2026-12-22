import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { TimePicker } from '@/components/driver/TimePicker';
import { LimeButton, PillButton } from '@/components/passenger/PassengerUI';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { EmptyState } from '@/components/ui/StateView';
import { useDemoStore } from '@/features/demo/store';
import { cancelRouteReminders, scheduleRouteReminders, supportsPhoneReminders } from '@/features/passenger/route-reminders';
import { MAX_SAVED_ROUTES, pinnedPlace, reminderOptions, routeTitle, savedRouteError, sameRoute, weekdays, weekdayShort, type ReminderMinutes, type SavedRouteDraft, type Weekday } from '@/features/passenger/saved-routes';
import { useSavedRoutesStore } from '@/features/passenger/saved-routes-store';
import { confirmAction, showNotice } from '@/features/ui/dialogs';
import { colors, radii, spacing } from '@/theme/tokens';

const reminderLabel = (minutes: ReminderMinutes) => (minutes === 0 ? 'Үгүй' : minutes === 60 ? '1 цаг' : `${minutes} мин`);
const presets: readonly { label: string; days: Weekday[] }[] = [
  { label: 'Ажлын өдөр', days: [1, 2, 3, 4, 5] },
  { label: 'Өдөр бүр', days: [1, 2, 3, 4, 5, 6, 7] },
];

function Toggle({ label, accessibilityLabel, on, onPress }: { label: string; accessibilityLabel?: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [styles.toggle, on && styles.toggleOn, pressed && styles.pressed]}>
      <AppText size={14} weight={on ? '900' : '700'} style={on ? styles.toggleOnText : undefined}>{label}</AppText>
    </Pressable>
  );
}

/** Save the trip on the home screen as a route, or edit a saved one (?id=…). */
export default function SavedRouteScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useSavedRoutesStore((state) => state.routes.find((route) => route.id === id) ?? null);
  const routes = useSavedRoutesStore((state) => state.routes);
  const add = useSavedRoutesStore((state) => state.add);
  const update = useSavedRoutesStore((state) => state.update);
  const remove = useSavedRoutesStore((state) => state.remove);
  const pickupPlace = useDemoStore((state) => state.pickupPlace);
  const destinationPlace = useDemoStore((state) => state.destinationPlace);

  const pickup = existing?.pickup ?? (pickupPlace ? pinnedPlace(pickupPlace) : null);
  const destination = existing?.destination ?? (destinationPlace ? pinnedPlace(destinationPlace) : null);
  const [time, setTime] = useState(existing?.time ?? '08:00');
  const [days, setDays] = useState<Weekday[]>(existing?.days ?? [1, 2, 3, 4, 5]);
  const [remindMinutes, setRemindMinutes] = useState<ReminderMinutes>(existing?.remindMinutes ?? 15);
  const [saving, setSaving] = useState(false);

  if (id && !existing) {
    return (
      <ScreenContainer bottomInset={false}>
        <ScreenHeader back title="Маршрут" />
        <EmptyState title="Маршрут олдсонгүй" description="Энэ маршрутыг устгасан байна." />
      </ScreenContainer>
    );
  }
  if (!pickup || !destination) {
    return (
      <ScreenContainer bottomInset={false}>
        <ScreenHeader back title="Маршрут хадгалах" />
        <EmptyState title="Эхлээд маршрутаа сонгоно уу" description="Нүүр хуудаснаас авах цэг, очих газраа сонгоод энд буцаж ирнэ үү." />
      </ScreenContainer>
    );
  }

  const draft: SavedRouteDraft = { pickup, destination, time, days, remindMinutes };
  const error = savedRouteError(draft);
  const duplicate = routes.some((route) => route.id !== existing?.id && sameRoute(route, draft));
  const full = !existing && routes.length >= MAX_SAVED_ROUTES;

  function toggleDay(day: Weekday) {
    setDays((current) => (current.includes(day) ? current.filter((item) => item !== day) : [...current, day]));
  }

  async function onSave() {
    if (error || duplicate || full || saving) return;
    setSaving(true);
    const saved = existing ? update(existing.id, draft) : add(draft);
    if (!saved) {
      setSaving(false);
      return;
    }
    const result = await scheduleRouteReminders(saved);
    setSaving(false);
    if (result === 'denied') {
      await showNotice('Мэдэгдэл хаалттай', 'Утасны тохиргооноос Замдаа-д мэдэгдэл зөвшөөрвөл хөдлөх цагаас өмнө сануулна. Одоогоор апп нээхэд нүүр хуудсанд сануулна.');
    }
    router.back();
  }

  async function onDelete() {
    if (!existing) return;
    if (!(await confirmAction('Маршрут устгах уу?', `${routeTitle(existing)} маршрут болон түүний сануулга устна.`, 'Устгах'))) return;
    await cancelRouteReminders(existing.id);
    remove(existing.id);
    router.back();
  }

  const remindNote = remindMinutes === 0
    ? 'Сануулга унтраалттай.'
    : supportsPhoneReminders
      ? `Хөдлөхөөс ${reminderLabel(remindMinutes)} өмнө утсанд мэдэгдэл ирнэ.`
      : `Хөдлөхөөс ${reminderLabel(remindMinutes)} өмнөөс нүүр хуудсанд сануулна. Утасны мэдэгдэл зөвхөн iOS/Android апп дээр.`;

  return (
    <ScreenContainer bottomInset={false}>
      <ScreenHeader back eyebrow="Хадгалсан маршрут" title={existing ? 'Маршрут засах' : 'Маршрут хадгалах'} />

      <View style={styles.card}>
        <View style={styles.place}>
          <View style={[styles.dot, styles.dotFrom]} />
          <View style={styles.grow}>
            <AppText size={12} tone="secondary">Авах цэг</AppText>
            <AppText size={16} weight="800" numberOfLines={1}>{pickup.name}</AppText>
          </View>
        </View>
        <View style={styles.line} />
        <View style={styles.place}>
          <View style={[styles.dot, styles.dotTo]} />
          <View style={styles.grow}>
            <AppText size={12} tone="secondary">Очих газар</AppText>
            <AppText size={16} weight="800" numberOfLines={1}>{destination.name}</AppText>
          </View>
        </View>
      </View>

      <AppText size={15} weight="900" style={styles.section}>Хөдлөх цаг</AppText>
      <TimePicker label="Хөдлөх цаг" value={time} onChange={setTime} />

      <AppText size={15} weight="900" style={styles.section}>Гараг</AppText>
      <View style={styles.row}>
        {weekdays.map((day) => <Toggle key={day} label={weekdayShort[day]} on={days.includes(day)} onPress={() => toggleDay(day)} />)}
      </View>
      <View style={styles.row}>
        {presets.map((preset) => <Toggle key={preset.label} label={preset.label} on={[...days].sort().join() === preset.days.join()} onPress={() => setDays(preset.days)} />)}
      </View>

      <AppText size={15} weight="900" style={styles.section}>Сануулах</AppText>
      <View style={styles.row}>
        {reminderOptions.map((minutes) => (
          <Toggle key={minutes} label={reminderLabel(minutes)} accessibilityLabel={minutes === 0 ? 'Сануулахгүй' : `${reminderLabel(minutes)} өмнө сануулах`} on={remindMinutes === minutes} onPress={() => setRemindMinutes(minutes)} />
        ))}
      </View>
      <View style={styles.note}>
        <AppIcon name="bell" size={16} color={colors.indigo} />
        <AppText size={13} tone="secondary" style={styles.grow}>{remindNote}</AppText>
      </View>

      {error || duplicate || full ? (
        <AppText size={13} style={styles.error}>{error ?? (duplicate ? 'Энэ маршрут энэ цагт аль хэдийн хадгалагдсан байна.' : `Хамгийн ихдээ ${MAX_SAVED_ROUTES} маршрут хадгална.`)}</AppText>
      ) : null}
      <LimeButton icon="bookmark" title={saving ? 'Хадгалж байна…' : existing ? 'Өөрчлөлт хадгалах' : 'Маршрут хадгалах'} disabled={Boolean(error) || duplicate || full || saving} onPress={() => void onSave()} style={styles.save} />
      {existing ? <PillButton icon="close" tone="danger" title="Маршрут устгах" onPress={() => void onDelete()} style={styles.delete} /> : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  pressed: { opacity: 0.7 },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.xs },
  place: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dot: { width: 12, height: 12, borderRadius: 6 },
  dotFrom: { backgroundColor: colors.indigo },
  dotTo: { backgroundColor: colors.primary },
  line: { width: 2, height: 14, marginLeft: 5, backgroundColor: colors.border },
  section: { marginTop: spacing.xl, marginBottom: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  toggle: { minWidth: 44, minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.indigoSoft, borderColor: colors.indigo },
  toggleOnText: { color: colors.indigo },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.xs },
  error: { color: colors.danger, marginTop: spacing.lg },
  save: { marginTop: spacing.xl },
  delete: { marginTop: spacing.md },
});
