import { calculatePassengerFare } from '@domain/engines/pricing';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { z } from 'zod';

import { hasRealDriverMap } from '@/components/driver/DriverGeoMap';
import { DriverMap } from '@/components/driver/DriverMap';
import { Card, Chip, DriverScreen, LimeButton, Row, SectionTitle, ToggleRow, TopBar, driverText, mnt, useDriverLocation } from '@/components/driver/DriverUi';
import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { estimateDriverRoute } from '@/features/demo/selectors';
import { driverStartXY, weekdayLabels, type MapXY, type RecurringRoute, type Weekday } from '@/features/driver/fixtures';
import { DEFAULT_ORIGIN, knownPlaces, publishOffer as publishOfferAction, saveRecurringRoute } from '@/features/driver/actions';
import { haversineKm } from '@/features/maps/demo-places';
import type { GeoPoint } from '@/features/maps/types';
import { useDriverStore } from '@/features/driver/store';
import { goBack } from '@/features/ui/navigation';
import { driverColors as c } from '@/theme/tokens';

const DEFAULT_ROUTE_KM = 12;
const TYPICAL_SHARED_KM = 6;
const MAX_DESTINATION = 30;
const MAX_QUICK_SEATS = 3;
const waitOptions = [5, 10, 15] as const;
const moreWaitOptions = [20, 30, 45] as const;
const timeOptions = ['06:30', '07:00', '07:30', '08:00', '08:30', '12:30', '17:30', '18:10', '18:40'] as const;
const weekdays: Weekday[] = [1, 2, 3, 4, 5, 6, 7];

/** Demo destinations the driver can tap on the map. */
const mapDestinations: { name: string; xy: MapXY }[] = [
  { name: 'Зайсан', xy: { x: 0.25, y: 0.9 } },
  { name: 'Сүхбаатарын талбай', xy: { x: 0.84, y: 0.4 } },
  { name: 'Шангри-Ла төв', xy: { x: 0.62, y: 0.86 } },
  { name: 'МУИС, 2-р байр', xy: { x: 0.84, y: 0.16 } },
  { name: 'Улсын их дэлгүүр', xy: { x: 0.5, y: 0.64 } },
];

const offerSchema = z.object({
  destination: z.string().trim().min(2, 'Хаашаа явахаа бичнэ үү.').max(MAX_DESTINATION),
  waitMinutes: z.number().int().min(1).max(60),
  seats: z.number().int().min(1).max(4),
});

const routeSchema = z.object({
  from: z.string().trim().min(3, 'Хаанаас хөдлөхөө оруулна уу.'),
  to: z.string().trim().min(3, 'Хаашаа явахаа оруулна уу.'),
  days: z.array(z.number().int().min(1).max(7)).min(1, 'Дор хаяж нэг өдөр сонгоно уу.'),
});

const range = (a: number, b: number, format: (value: number) => string) => (a === b ? format(a) : `${format(a)}–${format(b)}`);

function PreferencesCard() {
  const preferences = useDriverStore((state) => state.preferences);
  const setPreferences = useDriverStore((state) => state.setPreferences);
  return (
    <Card>
      <ToggleRow title="Зөвхөн эмэгтэй зорчигч" description="Эмэгтэй жолоочид илүү аюулгүй сонголт" value={preferences.womenOnlyPassengers} onChange={(value) => setPreferences({ womenOnlyPassengers: value })} />
      <ToggleRow title="Тамхи татахгүй" value={preferences.noSmoking} onChange={(value) => setPreferences({ noSmoking: value })} />
      <ToggleRow title="Ачаа тээш зөвшөөрнө" description="Унтраавал ачаатай хүсэлт харагдахгүй" value={preferences.luggageOk} onChange={(value) => setPreferences({ luggageOk: value })} />
    </Card>
  );
}

function Field({ label, value, onChange, placeholder, error, icon, helper, max }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; error?: string; icon: IconName; helper?: string; max?: number }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label} <Text style={styles.required}>*</Text></Text>
      <View style={[styles.inputBox, focused && styles.inputFocused, error ? styles.inputError : null]}>
        <AppIcon name={icon} color={c.indigoBright} />
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={c.muted}
          maxLength={max}
          style={styles.input}
        />
      </View>
      <View style={styles.helperRow}>
        <Text style={[styles.helper, error ? styles.errorText : null]}>{error ?? helper ?? ''}</Text>
        {max ? <Text style={styles.helper}>{value.length}/{max}</Text> : null}
      </View>
    </View>
  );
}

function QuickOfferEditor() {
  const offer = useDriverStore((state) => state.offer);
  const driverLocation = useDriverLocation();
  const [destination, setDestination] = useState(offer?.destination ?? '');
  const [waitMinutes, setWaitMinutes] = useState<number>(offer?.waitMinutes ?? 5);
  const [showMoreWait, setShowMoreWait] = useState(false);
  const [seats, setSeats] = useState(Math.min(offer?.seats ?? MAX_QUICK_SEATS, MAX_QUICK_SEATS));
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [mapWidth, setMapWidth] = useState(0);
  const MAP_HEIGHT = 250;

  const picked = mapDestinations.find((item) => item.name === destination.trim());
  const fullFare = calculatePassengerFare({ passengerCount: seats, sharedDistanceKm: TYPICAL_SHARED_KM, additionalDetourKm: 1.5 }).farePerPassenger;
  const soloFare = calculatePassengerFare({ passengerCount: 1, sharedDistanceKm: TYPICAL_SHARED_KM, additionalDetourKm: 1 }).farePerPassenger;
  const estimate = estimateDriverRoute({ routeKm: DEFAULT_ROUTE_KM, seats, maxDetourKm: 1.5 });

  function tapMap(event: GestureResponderEvent) {
    if (!mapWidth) return;
    const x = event.nativeEvent.locationX / mapWidth;
    const y = event.nativeEvent.locationY / MAP_HEIGHT;
    const nearest = [...mapDestinations].sort((a, b) => Math.hypot(a.xy.x - x, a.xy.y - y) - Math.hypot(b.xy.x - x, b.xy.y - y))[0];
    setDestination(nearest.name);
    setError(undefined);
  }

  function pickNearest(point: GeoPoint) {
    const nearest = [...mapDestinations].sort((a, b) => haversineKm(knownPlaces[a.name] ?? DEFAULT_ORIGIN, point) - haversineKm(knownPlaces[b.name] ?? DEFAULT_ORIGIN, point))[0];
    setDestination(nearest.name);
    setError(undefined);
  }

  async function submit() {
    const parsed = offerSchema.safeParse({ destination, waitMinutes, seats });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setSaving(true);
    const result = await publishOfferAction(parsed.data);
    setSaving(false);
    if (!result.ok) {
      setError(result.message ?? 'Санал илгээж чадсангүй.');
      return;
    }
    router.replace('/driver/requests');
  }

  return (
    <DriverScreen
      top={<TopBar title="Хурдан санал" onBack={() => goBack('/driver')} />}
      footer={<LimeButton title={offer ? 'Санал шинэчлэх' : 'Санал нийтлэх'} loading={saving} disabled={destination.trim().length < 2} onPress={() => void submit()} />}>
      <View onLayout={(event: LayoutChangeEvent) => setMapWidth(event.nativeEvent.layout.width)}>
        <DriverMap
          height={MAP_HEIGHT}
          car={driverStartXY}
          radius={{ ...driverStartXY, size: 110 }}
          radiusTone="lime"
          route={picked ? [driverStartXY, picked.xy] : []}
          geo={{
            stops: mapDestinations.map((item) => ({ id: item.name, label: item.name, location: knownPlaces[item.name] ?? DEFAULT_ORIGIN, tone: item.name === picked?.name ? 'dropoff' : 'stop' })),
            car: driverLocation,
            radiusMeters: 700,
            route: picked && knownPlaces[picked.name] ? [driverLocation, knownPlaces[picked.name]] : [],
            onPress: pickNearest,
          }}
          stops={mapDestinations.map((item) => ({ id: item.name, label: item.name, x: item.xy.x, y: item.xy.y, tone: item.name === picked?.name ? 'dropoff' : 'stop' }))}
          accessibilityLabel="Очих цэгээ газрын зурагт дарж сонгоно">
          {hasRealDriverMap ? null : <Pressable accessibilityRole="button" accessibilityLabel="Газрын зураг дээр дарж очих цэг сонгох" onPress={tapMap} style={StyleSheet.absoluteFill} />}
          <View pointerEvents="none" style={styles.hint}><AppIcon name="locate" color={c.indigoBright} /><Text style={styles.hintText}>Очих цэгээ газрын зурагт дарна уу</Text></View>
        </DriverMap>
      </View>
      <View style={styles.body}>
        <Field label="Хаашаа явах вэ?" icon="pin" value={destination} onChange={(value) => { setDestination(value); setError(undefined); }} placeholder="Жишээ нь: Зайсан" helper="Хаашаа явахаа цөөн үгээр тодорхойлно уу" error={error} max={MAX_DESTINATION} />

        <Text style={styles.label}>Хүлээх хугацаа</Text>
        <View style={styles.wrap}>
          {waitOptions.map((minutes) => <Chip key={minutes} grow label={`${minutes} мин`} selected={waitMinutes === minutes} onPress={() => { setWaitMinutes(minutes); setShowMoreWait(false); }} />)}
          <Chip role="button" grow label={waitOptions.some((m) => m === waitMinutes) ? 'Бусад' : `${waitMinutes} мин`} selected={!waitOptions.some((m) => m === waitMinutes)} accessibilityLabel="Бусад хугацаа" onPress={() => setShowMoreWait((value) => !value)} />
        </View>
        {showMoreWait ? <View style={[styles.wrap, styles.more]}>{moreWaitOptions.map((minutes) => <Chip key={minutes} label={`${minutes} мин`} selected={waitMinutes === minutes} onPress={() => { setWaitMinutes(minutes); setShowMoreWait(false); }} />)}</View> : null}

        <Text style={styles.label}>Суудлын тоо</Text>
        <View style={styles.wrap}>{Array.from({ length: MAX_QUICK_SEATS }, (_, index) => index + 1).map((value) => <Chip key={value} grow label={`${value}`} accessibilityLabel={`${value} суудал`} selected={seats === value} onPress={() => setSeats(value)} />)}</View>

        <Card tone="lavender" style={styles.estimate}>
          <View style={styles.rowBetween}>
            <Text style={driverText.small}>Нэг суудал</Text>
            <Text style={driverText.priceBig}>{range(fullFare, soloFare, mnt)}</Text>
          </View>
          <Row label="Бүтэн дүүрвэл танд (10% хассан)" value={`≈ ${mnt(estimate.maxRevenueMnt)}`} />
          <Row label="Шатахууны нөхөлт" value={range(estimate.minCoveragePercent, estimate.maxCoveragePercent, (value) => `${value}%`)} valueTone="success" />
          <Text style={driverText.small}>Үнийг систем зардал хуваалтаар тооцно: орлого машины зардлаас хэтрэхгүй (≤100%).</Text>
        </Card>

        <SectionTitle>Зорчигчийн тохиргоо</SectionTitle>
        <PreferencesCard />
      </View>
    </DriverScreen>
  );
}

function RecurringRouteEditor({ id }: { id?: string }) {
  const existing = useDriverStore((state) => state.routes.find((route) => route.id === id));
  const [from, setFrom] = useState(existing?.from ?? 'Гэр — 32-р хороо');
  const [to, setTo] = useState(existing?.to ?? 'Ажил — Сүхбаатарын талбай');
  const [departureTime, setDepartureTime] = useState(existing?.departureTime ?? '07:30');
  const [days, setDays] = useState<Weekday[]>(existing ? [...existing.days] : [1, 2, 3, 4, 5]);
  const [seats, setSeats] = useState(existing?.seats ?? 3);
  const [maxDetourKm, setMaxDetourKm] = useState(existing?.maxDetourKm ?? 1.5);
  const [errors, setErrors] = useState<Partial<Record<'from' | 'to' | 'days', string>>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const routeKm = existing?.routeKm ?? DEFAULT_ROUTE_KM;
  const estimate = estimateDriverRoute({ routeKm, seats, maxDetourKm });

  async function save() {
    const parsed = routeSchema.safeParse({ from, to, days });
    if (!parsed.success) {
      const next: typeof errors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'from' || field === 'to' || field === 'days') next[field] = issue.message;
      }
      setErrors(next);
      return;
    }
    const route: RecurringRoute = { ...existing, id: existing?.id ?? `route-${Date.now()}`, from: parsed.data.from, to: parsed.data.to, departureTime, days, routeKm, seats, maxDetourKm, active: true };
    setSaving(true);
    const result = await saveRecurringRoute(route, !existing);
    setSaving(false);
    if (!result.ok) {
      setSaveError(result.message ?? 'Маршрут хадгалж чадсангүй.');
      return;
    }
    goBack('/driver');
  }

  return (
    <DriverScreen
      top={<TopBar title={existing ? 'Маршрут засах' : 'Давтагдах маршрут'} onBack={() => goBack('/driver')} />}
      footer={<LimeButton title={existing ? 'Хадгалах' : 'Маршрут нэмэх'} loading={saving} onPress={() => void save()} />}>
      <View style={styles.body}>
        <Field label="Хаанаас" icon="locate" value={from} onChange={(value) => { setFrom(value); setErrors((e) => ({ ...e, from: undefined })); }} placeholder="Гэр" error={errors.from} />
        <Field label="Хаашаа" icon="pin" value={to} onChange={(value) => { setTo(value); setErrors((e) => ({ ...e, to: undefined })); }} placeholder="Ажил" error={errors.to} />
        <Text style={styles.label}>Хөдлөх цаг</Text>
        <View style={styles.wrap}>{timeOptions.map((time) => <Chip key={time} label={time} selected={departureTime === time} onPress={() => setDepartureTime(time)} />)}</View>
        <Text style={styles.label}>Давтагдах өдрүүд</Text>
        <View style={styles.wrap}>
          {weekdays.map((day) => <Chip key={day} role="checkbox" label={weekdayLabels[day]} selected={days.includes(day)} onPress={() => { setDays((current) => (current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort())); setErrors((e) => ({ ...e, days: undefined })); }} />)}
        </View>
        {errors.days ? <Text style={[styles.helper, styles.errorText]}>{errors.days}</Text> : null}
        <Text style={styles.label}>Суудлын тоо</Text>
        <View style={styles.wrap}>{[1, 2, 3, 4].map((value) => <Chip key={value} grow label={`${value}`} accessibilityLabel={`${value} суудал`} selected={seats === value} onPress={() => setSeats(value)} />)}</View>
        <Text style={styles.label}>Зөвшөөрөх тойруу зам</Text>
        <View style={styles.wrap}>{[0.5, 1.5, 3].map((value) => <Chip key={value} grow label={`${value} км`} selected={maxDetourKm === value} onPress={() => setMaxDetourKm(value)} />)}</View>
        {saveError ? <Text style={[styles.helper, styles.errorText]}>{saveError}</Text> : null}
        <Card tone="lavender" style={styles.estimate}>
          <Row label={`Нэг аялал · ~${routeKm} км`} value={`${range(estimate.minPassengers, estimate.maxPassengers, String)} зорчигч`} />
          <Row label="Танд орох (10% хассан)" value={range(estimate.minRevenueMnt, estimate.maxRevenueMnt, mnt)} valueTone="indigo" />
          <Row label="Шатахууны нөхөлт" value={range(estimate.minCoveragePercent, estimate.maxCoveragePercent, (value) => `${value}%`)} valueTone="success" />
        </Card>
        <SectionTitle>Зорчигчийн тохиргоо</SectionTitle>
        <PreferencesCard />
      </View>
    </DriverScreen>
  );
}

export default function DriverPublishScreen() {
  const { id, mode } = useLocalSearchParams<{ id?: string; mode?: string }>();
  return id || mode === 'recurring' ? <RecurringRouteEditor id={id} /> : <QuickOfferEditor />;
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 16 },
  hint: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, paddingHorizontal: 14, borderRadius: 23, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  hintText: { fontSize: 14, color: c.text },
  field: { marginBottom: 8 },
  label: { fontSize: 15, fontWeight: '800', color: c.text, marginBottom: 8, marginTop: 6 },
  required: { color: c.danger },
  inputBox: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 16, borderRadius: 6, borderWidth: 2, borderColor: c.indigoBorder, backgroundColor: '#FFFFFF' },
  inputFocused: { borderColor: c.indigoBright },
  inputError: { borderColor: c.danger },
  input: { flex: 1, minHeight: 52, fontSize: 16, fontWeight: '600', color: c.text },
  helperRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  helper: { fontSize: 12, color: c.muted },
  errorText: { color: c.danger },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  more: { marginTop: -2 },
  estimate: { marginTop: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
});
