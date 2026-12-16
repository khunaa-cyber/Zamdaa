import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';

import type { GeoPoint } from '@/features/maps/types';
import { colors, radii } from '@/theme/tokens';
import { mapFitKey, pointsFromFitKey } from '@/features/maps/map-fit';
import type { GoogleRouteMapProps, MapLineSpec, MapMarkerSpec } from './GoogleRouteMap';
import { MapMarkerView } from './IllustratedRouteMap';

const ULAANBAATAR_REGION = {
  latitude: 47.9184,
  longitude: 106.9177,
  latitudeDelta: 0.12,
  longitudeDelta: 0.12,
};

// Stable default: a new array per render would re-run the map effects.
const EMPTY_ROUTE: readonly GeoPoint[] = [];
const EMPTY_MARKERS: readonly MapMarkerSpec[] = [];
const EMPTY_LINES: readonly MapLineSpec[] = [];

export function GoogleRouteMap({ origin, destination, routeCoordinates = EMPTY_ROUTE, compact = false, fill = false, routeColor = colors.indigo, dashed = false, markers = EMPTY_MARKERS, lines = EMPTY_LINES, onPressMap }: GoogleRouteMapProps) {
  const mapRef = useRef<MapView>(null);
  const [mapReady, setMapReady] = useState(false);

  const fitKey = mapFitKey(routeCoordinates, origin, destination, markers);

  useEffect(() => {
    if (!mapReady) return;
    const points = pointsFromFitKey(fitKey);
    if (points.length === 1) {
      mapRef.current?.animateToRegion({ ...points[0], latitudeDelta: 0.015, longitudeDelta: 0.015 });
    } else if (points.length > 1) {
      mapRef.current?.fitToCoordinates(points, { edgePadding: { top: 54, right: 42, bottom: 54, left: 42 }, animated: true });
    }
  }, [fitKey, mapReady]);

  return (
    <View style={[styles.wrapper, compact && styles.compact, fill && styles.fill]}>
      <MapView
        ref={mapRef}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={ULAANBAATAR_REGION}
        loadingEnabled
        onMapReady={() => setMapReady(true)}
        mapType="standard"
        showsCompass={false}
        showsPointsOfInterests={false}
        toolbarEnabled={false}
        onPress={onPressMap ? (event) => onPressMap(event.nativeEvent.coordinate) : undefined}
        style={StyleSheet.absoluteFill}>
        {origin ? <Marker coordinate={origin} pinColor={colors.indigo} title="Эхлэх газар" /> : null}
        {destination ? <Marker coordinate={destination} pinColor={colors.danger} title="Очих газар" /> : null}
        {lines.map((line) => (line.coordinates.length > 1 ? (
          <Polyline key={line.id} coordinates={[...line.coordinates]} strokeColor={line.color} strokeWidth={line.width ?? 4} lineDashPattern={line.dashed ? [3, 8] : undefined} zIndex={1} />
        ) : null))}
        {routeCoordinates.length > 1 ? (
          <Polyline zIndex={2} coordinates={[...routeCoordinates]} strokeColor={routeColor} strokeWidth={5} lineDashPattern={dashed ? [2, 9] : undefined} />
        ) : null}
        {markers.map((marker) => (
          <Marker key={marker.id} coordinate={marker.coordinate} anchor={{ x: 0.5, y: 0.5 }} title={marker.title} onPress={marker.onPress}>
            <MapMarkerView marker={marker} />
          </Marker>
        ))}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { height: 250, overflow: 'hidden', borderRadius: radii.xl, backgroundColor: colors.mapBackground },
  compact: { height: 190 },
  fill: { flex: 1, height: undefined, borderRadius: 0 },
});
