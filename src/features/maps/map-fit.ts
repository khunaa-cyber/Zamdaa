import type { MapMarkerSpec } from '@/components/maps/GoogleRouteMap';

import type { GeoPoint } from './types';

/**
 * Serialises the points the camera should frame. The map re-fits only when this
 * string changes, so new marker arrays or a moving car do not reset the camera.
 */
export function mapFitKey(
  routeCoordinates: readonly GeoPoint[],
  origin: GeoPoint | null | undefined,
  destination: GeoPoint | null | undefined,
  markers: readonly MapMarkerSpec[],
): string {
  const points = routeCoordinates.length > 1
    ? routeCoordinates
    : [origin, destination, ...markers.filter((marker) => marker.fit !== false).map((marker) => marker.coordinate)];
  return points
    .filter((point): point is GeoPoint => Boolean(point))
    .map((point) => `${point.latitude.toFixed(5)},${point.longitude.toFixed(5)}`)
    .join('|');
}

export function pointsFromFitKey(key: string): GeoPoint[] {
  if (!key) return [];
  return key.split('|').map((pair) => {
    const [latitude, longitude] = pair.split(',').map(Number);
    return { latitude, longitude };
  });
}
