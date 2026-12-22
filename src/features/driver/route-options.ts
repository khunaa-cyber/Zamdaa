import { distanceBetweenPointsKm } from '@/features/database/postgis';
import type { GeoPoint, RouteDetails } from '@/features/maps/types';

/** One way the driver could take, as a card in the route editor. */
export type RouteOption = { key: string; coordinates: readonly GeoPoint[]; distanceKm: number; minutes: number | null; via: string | null; tag: string | null };

export function pathKm(path: readonly GeoPoint[]): number {
  let km = 0;
  for (let index = 1; index < path.length; index += 1) km += distanceBetweenPointsKm(path[index - 1], path[index]);
  return km;
}

const ROUTE_TAGS: Record<string, string> = { DEFAULT_ROUTE: 'Хамгийн хурдан', FUEL_EFFICIENT: 'Шатахуун хэмнэнэ' };

/** Google's options, with the way saved last time first when there is one. */
export function buildRouteOptions(saved: readonly GeoPoint[] | null, google: readonly RouteDetails[], estimated = false): RouteOption[] {
  const options: RouteOption[] = google.map((route, index) => ({
    key: `google-${index}-${route.distanceMeters}`,
    coordinates: route.coordinates.length > 1 ? route.coordinates : [],
    distanceKm: route.distanceKm,
    minutes: route.durationMinutes,
    via: route.description ?? (estimated ? 'Шулуун шугамаар тооцсон' : null),
    tag: route.labels?.map((label) => ROUTE_TAGS[label]).find(Boolean) ?? null,
  })).filter((option) => option.coordinates.length > 1);
  if (saved && saved.length > 1) options.unshift({ key: 'saved', coordinates: saved, distanceKm: pathKm(saved), minutes: null, via: null, tag: 'Хадгалсан' });
  return options;
}
