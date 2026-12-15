import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { GeoPoint } from '@/features/maps/types';
import { colors, radii } from '@/theme/tokens';

import type { GoogleRouteMapProps, MapMarkerSpec } from './GoogleRouteMap';
import { StreetBackdrop } from './StreetBackdrop';

type Size = { width: number; height: number };
type Pixel = { x: number; y: number };

const PADDING = 56;

/** Fits the given points into the view; a single point lands in the middle. */
function createProjection(points: readonly GeoPoint[], size: Size): (point: GeoPoint) => Pixel {
  const latitudes = points.map((point) => point.latitude);
  const longitudes = points.map((point) => point.longitude);
  const minLat = Math.min(...latitudes);
  const maxLat = Math.max(...latitudes);
  const minLng = Math.min(...longitudes);
  const maxLng = Math.max(...longitudes);
  const scale = (value: number, min: number, max: number, length: number) =>
    max === min ? length / 2 : PADDING + ((value - min) / (max - min)) * Math.max(0, length - PADDING * 2);
  return (point) => ({
    x: scale(point.longitude, minLng, maxLng, size.width),
    y: size.height - scale(point.latitude, minLat, maxLat, size.height),
  });
}

/** Drawn stand-in for GoogleRouteMap: same markers and route, no network or API key. */
export function IllustratedRouteMap({ origin, destination, routeCoordinates = [], compact = false, fill = false, routeColor = colors.indigo, dashed = false, markers = [] }: GoogleRouteMapProps) {
  const [size, setSize] = useState<Size | null>(null);
  const allMarkers: MapMarkerSpec[] = [
    ...(origin ? [{ id: 'origin', coordinate: origin, title: 'Эхлэх газар', color: colors.indigo, variant: 'dot' as const }] : []),
    ...(destination ? [{ id: 'destination', coordinate: destination, title: 'Очих газар', color: colors.danger, variant: 'dot' as const }] : []),
    ...markers,
  ];
  const points = [...allMarkers.map((marker) => marker.coordinate), ...routeCoordinates];
  const project = size && points.length > 0 ? createProjection(points, size) : null;
  const path = project ? routeCoordinates.map(project) : [];

  return (
    <View
      accessibilityLabel="Газрын зураг"
      onLayout={(event) => setSize({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
      style={[styles.map, compact && styles.compact, fill && styles.fill]}>
      <StreetBackdrop />
      {path.slice(1).map((end, index) => {
        const start = path[index];
        const length = Math.hypot(end.x - start.x, end.y - start.y);
        const angle = Math.atan2(end.y - start.y, end.x - start.x);
        return (
          <View
            key={index}
            pointerEvents="none"
            style={[
              styles.segment,
              dashed ? { borderTopWidth: 4, borderStyle: 'dotted', borderColor: routeColor } : { backgroundColor: routeColor },
              { width: length, left: (start.x + end.x - length) / 2, top: (start.y + end.y) / 2 - 2, transform: [{ rotate: `${angle}rad` }] },
            ]}
          />
        );
      })}
      {project ? allMarkers.map((marker) => {
        const { x, y } = project(marker.coordinate);
        return (
          <Pressable
            key={marker.id}
            accessibilityRole={marker.onPress ? 'button' : 'image'}
            accessibilityLabel={marker.title}
            disabled={!marker.onPress}
            hitSlop={8}
            onPress={marker.onPress}
            style={[styles.anchor, { left: x - 90, top: y - 22 }]}>
            <MapMarkerView marker={marker} />
          </Pressable>
        );
      }) : null}
    </View>
  );
}

/** Marker artwork shared by the illustrated map and the native map. */
export function MapMarkerView({ marker }: { marker: MapMarkerSpec }) {
  if (marker.variant === 'label') {
    return (
      <View style={[styles.label, { backgroundColor: marker.color }]}>
        <Text numberOfLines={1} style={[styles.labelText, { color: marker.textColor ?? colors.surface }]}>{marker.glyph ?? marker.title}</Text>
      </View>
    );
  }
  if (marker.variant === 'dot') {
    return (
      <View style={styles.haloWrap}>
        <View style={[styles.halo, { backgroundColor: marker.color }]} />
        <View style={[styles.dot, { backgroundColor: marker.color }]} />
      </View>
    );
  }
  return (
    <View style={[styles.badge, { backgroundColor: marker.color }]}>
      <Text style={styles.badgeText}>{marker.glyph ?? '•'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: 250, overflow: 'hidden', borderRadius: radii.xl },
  compact: { height: 190 },
  fill: { flex: 1, height: undefined, borderRadius: 0 },
  segment: { position: 'absolute', height: 4, borderRadius: 2 },
  anchor: { position: 'absolute', width: 180, height: 44, alignItems: 'center', justifyContent: 'center' },
  label: { maxWidth: 180, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radii.pill, borderWidth: 2, borderColor: colors.surface },
  labelText: { fontSize: 12, fontWeight: '800' },
  haloWrap: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 44, height: 44, borderRadius: 22, opacity: 0.16 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 4, borderColor: colors.surface },
  badge: { minWidth: 30, height: 30, paddingHorizontal: 6, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface },
  badgeText: { color: colors.surface, fontSize: 13, fontWeight: '900' },
});
