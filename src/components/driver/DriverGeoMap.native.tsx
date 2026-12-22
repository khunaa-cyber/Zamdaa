import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';

import type { GeoPoint } from '@/features/maps/types';
import { driverColors as c } from '@/theme/tokens';

import type { DriverGeoMapProps, GeoStop } from './DriverGeoMap.types';

/** react-native-maps ships in Expo Go: Apple Maps on iOS, Google Maps on Android. */
export const hasRealDriverMap = true;

const ULAANBAATAR = { latitude: 47.9184, longitude: 106.9177, latitudeDelta: 0.08, longitudeDelta: 0.08 };
const EMPTY: readonly never[] = [];
const EMPTY_LINES: readonly (readonly GeoPoint[])[] = [];
/** Room for the top pills, the label above each pin (~180 px wide) and the bottom pills. */
const FIT_PADDING = { top: 120, right: 100, bottom: 70, left: 100 };

function StopMarker({ stop }: { stop: GeoStop }) {
  const tone = stop.tone ?? 'stop';
  return (
    <View style={styles.markerWrap}>
      <View style={[styles.label, tone === 'pickup' && styles.labelPickup, tone === 'dropoff' && styles.labelDropoff, tone === 'done' && styles.labelDone, tone === 'route' && styles.labelRoute]}>
        <Text numberOfLines={1} style={[styles.labelText, (tone === 'dropoff' || tone === 'done') && styles.labelTextInverse, tone === 'route' && styles.labelTextRoute]}>{stop.label}</Text>
        {stop.badge ? <View style={styles.badge}><Text style={styles.badgeText}>{stop.badge}</Text></View> : null}
      </View>
      <View style={[styles.pin, tone === 'pickup' && styles.pinPickup, tone === 'dropoff' && styles.pinDropoff, tone === 'done' && styles.pinDone, tone === 'route' && styles.pinRoute]} />
    </View>
  );
}

export function DriverGeoMap({ height, stops, car, route = EMPTY, commute = EMPTY, alternatives = EMPTY_LINES, radiusMeters, radiusTone = 'indigo', onPress, children, accessibilityLabel = 'Газрын зураг' }: DriverGeoMapProps) {
  const mapRef = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const points = useMemo(() => [...(car ? [car] : []), ...stops.map((stop) => stop.location), ...route, ...commute, ...alternatives.flat()], [car, stops, route, commute, alternatives]);
  const fitKey = points.map((point) => `${point.latitude.toFixed(4)},${point.longitude.toFixed(4)}`).join('|');

  useEffect(() => {
    if (!ready || points.length === 0) return;
    if (points.length === 1) mapRef.current?.animateToRegion({ ...points[0], latitudeDelta: 0.02, longitudeDelta: 0.02 });
    else mapRef.current?.fitToCoordinates(points, { edgePadding: FIT_PADDING, animated: true });
    // Refit only when the set of places changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fitKey]);

  return (
    <View style={[styles.wrap, { height }]} accessibilityLabel={accessibilityLabel}>
      <MapView
        ref={mapRef}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={ULAANBAATAR}
        onMapReady={() => setReady(true)}
        onPress={onPress ? (event) => onPress(event.nativeEvent.coordinate) : undefined}
        showsCompass={false}
        showsPointsOfInterests={false}
        toolbarEnabled={false}
        style={StyleSheet.absoluteFill}>
        {car && radiusMeters ? <Circle center={car} radius={radiusMeters} strokeColor={radiusTone === 'lime' ? c.limePressed : c.indigoBorder} fillColor={radiusTone === 'lime' ? 'rgba(208,250,66,0.24)' : 'rgba(53,37,205,0.06)'} strokeWidth={1.5} /> : null}
        {alternatives.map((line, index) => (line.length > 1 ? <Polyline key={`alt-${index}`} coordinates={[...line]} strokeColor="#9C978F" strokeWidth={5} lineCap="round" lineJoin="round" zIndex={0} /> : null))}
        {commute.length > 1 ? <Polyline coordinates={[...commute]} strokeColor={c.ink} strokeWidth={11} lineCap="round" lineJoin="round" zIndex={1} /> : null}
        {commute.length > 1 ? <Polyline coordinates={[...commute]} strokeColor={c.lime} strokeWidth={6} lineCap="round" lineJoin="round" zIndex={2} /> : null}
        {route.length > 1 ? <Polyline zIndex={3} coordinates={[...route]} strokeColor={c.indigo} strokeWidth={5} /> : null}
        {stops.map((stop) => (
          <Marker key={stop.id} coordinate={stop.location} anchor={{ x: 0.5, y: 1 }} title={stop.label}>
            <StopMarker stop={stop} />
          </Marker>
        ))}
        {car ? (
          <Marker coordinate={car} anchor={{ x: 0.5, y: 0.5 }} title="Таны машин">
            <View style={styles.carHalo}><View style={styles.car}><View style={styles.carGlass} /></View></View>
          </Marker>
        ) : null}
      </MapView>
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', overflow: 'hidden', backgroundColor: c.mapLand },
  markerWrap: { alignItems: 'center', maxWidth: 180 },
  label: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 180, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: c.line },
  labelPickup: { backgroundColor: c.lime, borderColor: c.limePressed },
  labelDropoff: { backgroundColor: c.indigo, borderColor: c.indigo },
  labelDone: { backgroundColor: c.success, borderColor: c.success },
  labelRoute: { backgroundColor: c.ink, borderColor: c.ink },
  labelTextRoute: { color: c.lime },
  pinRoute: { backgroundColor: c.lime, borderColor: c.ink },
  labelText: { fontSize: 11, fontWeight: '700', color: c.text, flexShrink: 1 },
  labelTextInverse: { color: '#FFFFFF' },
  badge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ink },
  badgeText: { fontSize: 10, fontWeight: '900', color: c.lime },
  pin: { width: 12, height: 12, marginTop: 3, borderRadius: 6, backgroundColor: '#8E8A84', borderWidth: 2, borderColor: '#FFFFFF' },
  pinPickup: { width: 16, height: 16, borderRadius: 8, backgroundColor: c.lime, borderColor: c.ink },
  pinDropoff: { width: 16, height: 16, borderRadius: 8, backgroundColor: c.indigo },
  pinDone: { backgroundColor: c.success },
  carHalo: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(53,37,205,0.14)' },
  car: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.indigo, borderWidth: 3, borderColor: '#FFFFFF' },
  carGlass: { width: 10, height: 6, borderRadius: 2, backgroundColor: '#FFFFFF' },
});
