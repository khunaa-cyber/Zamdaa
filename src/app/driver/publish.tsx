import { calculatePassengerFare } from '@domain/engines/pricing';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { z } from 'zod';

import { hasRealDriverMap } from '@/components/driver/DriverGeoMap';
import { DriverMap } from '@/components/driver/DriverMap';
import { PlaceAutocompleteField } from '@/components/driver/PlaceAutocompleteField';
import { Card, Chip, DriverScreen, LimeButton, Row, SectionTitle, Tag, ToggleRow, TopBar, driverText, useDriverLocation } from '@/components/driver/DriverUi';
import { AppIcon } from '@/components/ui/AppIcon';
import { estimateDriverRoute } from '@/features/demo/selectors';
import { driverStartXY, weekdayLabels, type MapXY, type RecurringRoute, type Weekday } from '@/features/driver/fixtures';
import { DEFAULT_ORIGIN, knownPlaces, publishOffer as publishOfferAction, saveRecurringRoute } from '@/features/driver/actions';
import { describePoint } from '@/features/maps/device-location';
import { hasGoogleMapsApiKey } from '@/features/maps/google-maps-service';
import { buildRouteOptions, type RouteOption } from '@/features/driver/route-options';
import type { GeoPoint, PlaceSuggestion } from '@/features/maps/types';
import { useRouteOptions } from '@/features/maps/use-google-route';
import { useDriverStore } from '@/features/driver/store';
import { goBack } from '@/features/ui/navigation';
import { formatMnt } from '@/features/ui/format';
import { driverColors as c } from '@/theme/tokens';
import { plainError } from '@/features/ui/errors';

const DEFAULT_ROUTE_KM = 12;
const TYPICAL_SHARED_KM = 6;
const MAX_DESTINATION = 60;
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

function QuickOfferEditor() {
  const offer = useDriverStore((state) => state.offer);
  const driverLocation = useDriverLocation();
  const [destination, setDestination] = useState(offer?.destination ?? '');
  const [destPlace, setDestPlace] = useState<PlaceSuggestion | null>(placeFromRoute(offer?.destination, offer?.destinationGeo, 'offer-destination'));
  const [waitMinutes, setWaitMinutes] = useState<number>(offer?.waitMinutes ?? 5);
  const [showMoreWait, setShowMoreWait] = useState(false);
  const [seats, setSeats] = useState(Math.min(offer?.seats ?? MAX_QUICK_SEATS, MAX_QUICK_SEATS));
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [mapWidth, setMapWidth] = useState(0);
  const MAP_HEIGHT = 250;

  const picked = mapDestinations.find((item) => item.name === destination.trim());
  const fullFare = calculatePassengerFare({ passengerCount: seats, sharedDistanceKm: TYPICAL_SHARED_KM, additionalDetourKm: 0 }).farePerPassenger;
  const soloFare = calculatePassengerFare({ passengerCount: 1, sharedDistanceKm: TYPICAL_SHARED_KM, additionalDetourKm: 1 }).farePerPassenger;
  const estimate = estimateDriverRoute({ routeKm: DEFAULT_ROUTE_KM, seats, maxDetourKm: 0 });

  function tapMap(event: GestureResponderEvent) {
    if (!mapWidth) return;
    const x = event.nativeEvent.locationX / mapWidth;
    const y = event.nativeEvent.locationY / MAP_HEIGHT;
    const nearest = [...mapDestinations].sort((a, b) => Math.hypot(a.xy.x - x, a.xy.y - y) - Math.hypot(b.xy.x - x, b.xy.y - y))[0];
    const location = knownPlaces[nearest.name];
    if (location) choose({ id: nearest.name, name: nearest.name, address: '', location });
    else setDestination(nearest.name);
    setError(undefined);
  }

  function choose(place: PlaceSuggestion) {
    setDestination(place.name.slice(0, MAX_DESTINATION));
    setDestPlace(place);
    setError(undefined);
  }

  async function pickOnMap(point: GeoPoint) {
    choose(await describePoint(point));
  }

  async function submit() {
    const parsed = offerSchema.safeParse({ destination, waitMinutes, seats });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setSaving(true);
    const result = await publishOfferAction({ ...parsed.data, destinationGeo: destPlace?.location ?? (picked ? knownPlaces[picked.name] : undefined) });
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
            stops: destPlace
              ? [{ id: 'destination', label: `Хаашаа: ${destPlace.name}`, location: destPlace.location, tone: 'dropoff' }]
              : mapDestinations.map((item) => ({ id: item.name, label: item.name, location: knownPlaces[item.name] ?? DEFAULT_ORIGIN, tone: 'stop' })),
            car: driverLocation,
            radiusMeters: 700,
            route: destPlace ? [driverLocation, destPlace.location] : [],
            onPress: (point) => void pickOnMap(point),
          }}
          stops={mapDestinations.map((item) => ({ id: item.name, label: item.name, x: item.xy.x, y: item.xy.y, tone: item.name === picked?.name ? 'dropoff' : 'stop' }))}
          accessibilityLabel="Очих цэгээ газрын зурагт дарж сонгоно">
          {hasRealDriverMap ? null : <Pressable accessibilityRole="button" accessibilityLabel="Газрын зураг дээр дарж очих цэг сонгох" onPress={tapMap} style={StyleSheet.absoluteFill} />}
          <View pointerEvents="none" style={styles.hint}><AppIcon name="locate" color={c.indigoBright} /><Text style={styles.hintText}>Очих цэгээ газрын зурагт дарна уу</Text></View>
        </DriverMap>
      </View>
      <View style={styles.body}>
        <PlaceAutocompleteField
          label="Хаашаа явах вэ?"
          icon="pin"
          value={destination}
          placeholder="Очих газраа бичнэ үү"
          near={driverLocation}
          selected={Boolean(destPlace)}
          onChangeText={(value) => { setDestination(value); setDestPlace(null); setError(undefined); }}
          onSelect={choose}
          helper="Бичиж эхлэхэд боломжит газрууд гарч ирнэ"
          error={error}
          maxLength={MAX_DESTINATION}
        />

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
            <Text style={driverText.priceBig}>{range(fullFare, soloFare, formatMnt)}</Text>
          </View>
          <Row label="Бүтэн дүүрвэл танд (10% хассан)" value={`≈ ${formatMnt(estimate.maxRevenueMnt)}`} />
          <Row label="Шатахууны нөхөлт" value={range(estimate.minCoveragePercent, estimate.maxCoveragePercent, (value) => `${value}%`)} valueTone="success" />
          <Text style={driverText.small}>Үнийг систем зардал хуваалтаар тооцно: орлого машины зардлаас хэтрэхгүй (≤100%).</Text>
        </Card>

        <SectionTitle>Зорчигчийн тохиргоо</SectionTitle>
        <PreferencesCard />
      </View>
    </DriverScreen>
  );
}

function RouteOptionCard({ option, letter, selected, onPress }: { option: RouteOption; letter: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`Зам ${letter}: ${option.distanceKm.toFixed(1)} км${option.minutes ? `, ${option.minutes} минут` : ''}${option.via ? `, ${option.via}-аар` : ''}`}
      onPress={onPress}
      style={[styles.routeOption, selected && styles.routeOptionSelected]}>
      <View style={[styles.routeLetter, selected && styles.routeLetterSelected]}><Text style={[styles.routeLetterText, selected && styles.routeLetterTextSelected]}>{letter}</Text></View>
      <View style={styles.grow}>
        <Text style={styles.routeMain}>{option.distanceKm.toFixed(1)} км{option.minutes ? ` · ${option.minutes} мин` : ''}</Text>
        <Text style={styles.routeVia} numberOfLines={1}>{option.via ? (option.via.startsWith('Шулуун') ? `${option.via} (Google холбогдоогүй)` : `${option.via}-аар`) : option.tag === 'Хадгалсан' ? 'Өмнө сонгосон зам' : 'Google-ийн санал болгосон зам'}</Text>
      </View>
      {option.tag ? <Tag label={option.tag} /> : null}
      {selected ? <AppIcon name="check" size={18} color={c.indigoBright} /> : null}
    </Pressable>
  );
}

function placeFromRoute(name: string | undefined, point: GeoPoint | undefined | null, id: string): PlaceSuggestion | null {
  return name && point ? { id, name, address: '', location: point } : null;
}

function RecurringRouteEditor({ id }: { id?: string }) {
  const existing = useDriverStore((state) => state.routes.find((route) => route.id === id));
  const driverLocation = useDriverLocation();
  const [from, setFrom] = useState(existing?.from ?? '');
  const [to, setTo] = useState(existing?.to ?? '');
  const [fromPlace, setFromPlace] = useState<PlaceSuggestion | null>(placeFromRoute(existing?.from, existing?.fromGeo ?? existing?.remote?.origin, 'route-from'));
  const [toPlace, setToPlace] = useState<PlaceSuggestion | null>(placeFromRoute(existing?.to, existing?.toGeo ?? existing?.remote?.destination, 'route-to'));
  const [mapTarget, setMapTarget] = useState<'from' | 'to'>(existing ? 'to' : 'from');
  const [describing, setDescribing] = useState(false);
  const [departureTime, setDepartureTime] = useState(existing?.departureTime ?? '07:30');
  const [days, setDays] = useState<Weekday[]>(existing ? [...existing.days] : [1, 2, 3, 4, 5]);
  const [seats, setSeats] = useState(existing?.seats ?? 3);
  // Driver-first: by default the route never bends; passengers walk to it.
  const [maxDetourKm, setMaxDetourKm] = useState(existing?.maxDetourKm ?? 0);
  const [errors, setErrors] = useState<Partial<Record<'from' | 'to' | 'days', string>>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const optionsQuery = useRouteOptions(fromPlace, toPlace);
  const [chosenRoute, setChosenRoute] = useState(0);
  // The way saved last time stays first while both ends are unchanged.
  const savedPath = existing?.path && fromPlace?.id === 'route-from' && toPlace?.id === 'route-to' ? existing.path : null;
  const routeOptions = useMemo(() => buildRouteOptions(savedPath, optionsQuery.data ?? [], !hasGoogleMapsApiKey()), [optionsQuery.data, savedPath]);
  const chosen = routeOptions[Math.min(chosenRoute, routeOptions.length - 1)] ?? null;
  const routeKm = chosen ? Math.max(1, Math.round(chosen.distanceKm * 10) / 10) : existing?.routeKm ?? DEFAULT_ROUTE_KM;
  const estimate = estimateDriverRoute({ routeKm, seats, maxDetourKm });

  function assign(target: 'from' | 'to', place: PlaceSuggestion) {
    setChosenRoute(0);
    if (target === 'from') {
      setFrom(place.name);
      setFromPlace(place);
      setErrors((e) => ({ ...e, from: undefined }));
      if (!toPlace) setMapTarget('to');
    } else {
      setTo(place.name);
      setToPlace(place);
      setErrors((e) => ({ ...e, to: undefined }));
    }
  }

  async function pickOnMap(point: GeoPoint) {
    setDescribing(true);
    assign(mapTarget, await describePoint(point));
    setDescribing(false);
  }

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
    const route: RecurringRoute = {
      ...existing,
      id: existing?.id ?? `route-${Date.now()}`,
      from: parsed.data.from,
      to: parsed.data.to,
      fromGeo: fromPlace?.location,
      toGeo: toPlace?.location,
      path: chosen?.coordinates,
      departureTime, days, routeKm, seats, maxDetourKm, active: true,
    };
    setSaving(true);
    const result = await saveRecurringRoute(route, !existing);
    setSaving(false);
    if (!result.ok) {
      setSaveError(result.message ?? 'Маршрут хадгалж чадсангүй.');
      return;
    }
    goBack('/driver');
  }

  const mapStops = [
    ...(fromPlace ? [{ id: 'from', label: `Хаанаас: ${fromPlace.name}`, location: fromPlace.location, tone: 'pickup' as const }] : []),
    ...(toPlace ? [{ id: 'to', label: `Хаашаа: ${toPlace.name}`, location: toPlace.location, tone: 'dropoff' as const }] : []),
  ];
  const mapRoute = chosen ? [...chosen.coordinates] : fromPlace && toPlace ? [fromPlace.location, toPlace.location] : [];
  const otherRoutes = routeOptions.filter((option) => option !== chosen).map((option) => option.coordinates);

  return (
    <DriverScreen
      top={<TopBar title={existing ? 'Маршрут засах' : 'Давтагдах маршрут'} onBack={() => goBack('/driver')} />}
      footer={<LimeButton title={existing ? 'Хадгалах' : 'Маршрут нэмэх'} loading={saving} onPress={() => void save()} />}>
      <DriverMap
        height={260}
        car={driverStartXY}
        stops={[
          ...(fromPlace ? [{ id: 'from', label: fromPlace.name, x: 0.22, y: 0.72, tone: 'pickup' as const }] : []),
          ...(toPlace ? [{ id: 'to', label: toPlace.name, x: 0.78, y: 0.28, tone: 'dropoff' as const }] : []),
        ]}
        route={fromPlace && toPlace ? [{ x: 0.22, y: 0.72 }, { x: 0.78, y: 0.28 }] : []}
        geo={{ stops: mapStops, car: driverLocation, route: mapRoute, alternatives: otherRoutes, onPress: (point) => void pickOnMap(point) }}
        accessibilityLabel="Маршрутын газрын зураг: дарж цэг сонгоно">
        {hasRealDriverMap ? (
          <View pointerEvents="box-none" style={styles.hint}>
            <AppIcon name={mapTarget === 'from' ? 'locate' : 'pin'} color={c.indigoBright} />
            <Text style={[styles.hintText, styles.grow]} numberOfLines={1}>{describing ? 'Хаягийг тодорхойлж байна…' : `Газрын зураг дээр дарж ${mapTarget === 'from' ? 'хаанаас' : 'хаашаа'} цэгээ сонгоно уу`}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Сонгох цэгийг солих" hitSlop={8} onPress={() => setMapTarget((value) => (value === 'from' ? 'to' : 'from'))} style={styles.hintSwitch}>
              <Text style={styles.hintSwitchText}>{mapTarget === 'from' ? 'A' : 'B'}</Text>
            </Pressable>
          </View>
        ) : null}
      </DriverMap>
      <View style={styles.body}>
        <PlaceAutocompleteField
          label="Хаанаас"
          icon="locate"
          value={from}
          placeholder="Хаяг, байр, газрын нэр бичнэ үү"
          near={driverLocation}
          selected={Boolean(fromPlace)}
          allowCurrentLocation
          onFocus={() => setMapTarget('from')}
          onChangeText={(value) => { setFrom(value); setFromPlace(null); setErrors((e) => ({ ...e, from: undefined })); }}
          onSelect={(place) => assign('from', place)}
          error={errors.from}
        />
        <PlaceAutocompleteField
          label="Хаашаа"
          icon="pin"
          value={to}
          placeholder="Газрын нэр бичнэ үү"
          near={fromPlace?.location ?? driverLocation}
          selected={Boolean(toPlace)}
          onFocus={() => setMapTarget('to')}
          onChangeText={(value) => { setTo(value); setToPlace(null); setErrors((e) => ({ ...e, to: undefined })); }}
          onSelect={(place) => assign('to', place)}
          error={errors.to}
        />
        {fromPlace && toPlace ? (
          <>
            <Text style={styles.label}>Явах зам</Text>
            <Text style={styles.helper}>Зорчигчид таны сонгосон зам дээр алхаж ирж сууна. Зам тань өөрчлөгдөхгүй.</Text>
            {optionsQuery.isPending ? <Text style={styles.helper}>Боломжит замуудыг тооцоолж байна…</Text> : null}
            {optionsQuery.isError ? <Text style={[styles.helper, styles.errorText]}>{plainError(optionsQuery.error.message)}</Text> : null}
            <View style={styles.routeOptions}>
              {routeOptions.map((option, index) => (
                <RouteOptionCard key={option.key} option={option} letter={String.fromCharCode(65 + index)} selected={option === chosen} onPress={() => setChosenRoute(index)} />
              ))}
            </View>
          </>
        ) : null}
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
        <View style={styles.wrap}>{[0, 0.5, 1.5].map((value) => <Chip key={value} grow label={value === 0 ? 'Тойрохгүй' : `${value} км`} accessibilityLabel={value === 0 ? 'Тойруу замгүй' : `${value} км тойруу зам`} selected={maxDetourKm === value} onPress={() => setMaxDetourKm(value)} />)}</View>
        <Text style={styles.helper}>{maxDetourKm === 0 ? 'Та замаа өөрчлөхгүй: зорчигч таны зам дээр алхаж ирж суугаад, зам дээр буух болно.' : `Замаасаа ${maxDetourKm} км хүртэл хазайж зорчигч авч болно.`}</Text>
        {saveError ? <Text style={[styles.helper, styles.errorText]}>{saveError}</Text> : null}
        <Card tone="lavender" style={styles.estimate}>
          <Row label={`Нэг аялал · ~${routeKm} км`} value={`${range(estimate.minPassengers, estimate.maxPassengers, String)} зорчигч`} />
          <Row label="Танд орох (10% хассан)" value={range(estimate.minRevenueMnt, estimate.maxRevenueMnt, formatMnt)} valueTone="indigo" />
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
  grow: { flex: 1 },
  routeOptions: { gap: 8, marginBottom: 6 },
  routeOption: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 2, borderColor: c.line, backgroundColor: '#FFFFFF' },
  routeOptionSelected: { borderColor: c.indigoBright, backgroundColor: c.indigoSoft },
  routeLetter: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: c.line },
  routeLetterSelected: { backgroundColor: c.indigoBright },
  routeLetterText: { fontSize: 14, fontWeight: '900', color: c.text },
  routeLetterTextSelected: { color: '#FFFFFF' },
  routeMain: { fontSize: 15, fontWeight: '800', color: c.text },
  routeVia: { fontSize: 12, color: c.muted, marginTop: 2 },
  hintSwitch: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: c.indigoBright },
  hintSwitchText: { fontSize: 13, fontWeight: '900', color: '#FFFFFF' },
  label: { fontSize: 15, fontWeight: '800', color: c.text, marginBottom: 8, marginTop: 6 },
  helper: { fontSize: 12, color: c.muted },
  errorText: { color: c.danger },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  more: { marginTop: -2 },
  estimate: { marginTop: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
});
