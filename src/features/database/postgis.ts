import { z } from 'zod';

import type { GeoPoint } from '@/features/maps/types';

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;

  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

export function decodePostgisPoint(hex: string): GeoPoint | null {
  const bytes = hexToBytes(hex);
  if (!bytes || bytes.length < 21) return null;

  const littleEndian = bytes[0] === 1;
  if (!littleEndian && bytes[0] !== 0) return null;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const geometryType = view.getUint32(1, littleEndian);
  if ((geometryType & 0xff) !== 1) return null;

  const hasSrid = (geometryType & 0x20000000) !== 0;
  const coordinateOffset = hasSrid ? 9 : 5;
  if (bytes.length < coordinateOffset + 16) return null;

  const longitude = view.getFloat64(coordinateOffset, littleEndian);
  const latitude = view.getFloat64(coordinateOffset + 8, littleEndian);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;

  return { latitude, longitude };
}

/** A LINESTRING from PostgREST's hex EWKB (driver_routes.route_polyline); null if it is anything else. */
export function decodePostgisLine(hex: string | null | undefined): GeoPoint[] | null {
  if (!hex) return null;
  const bytes = hexToBytes(hex);
  if (!bytes || bytes.length < 9) return null;
  const littleEndian = bytes[0] === 1;
  if (!littleEndian && bytes[0] !== 0) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const geometryType = view.getUint32(1, littleEndian);
  if ((geometryType & 0xff) !== 2) return null;
  let offset = (geometryType & 0x20000000) !== 0 ? 9 : 5;
  if (bytes.length < offset + 4) return null;
  const count = view.getUint32(offset, littleEndian);
  offset += 4;
  if (count < 2 || bytes.length < offset + count * 16) return null;
  const points: GeoPoint[] = [];
  for (let index = 0; index < count; index += 1) {
    const longitude = view.getFloat64(offset + index * 16, littleEndian);
    const latitude = view.getFloat64(offset + index * 16 + 8, littleEndian);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    points.push({ latitude, longitude });
  }
  return points;
}

/**
 * Ramer–Douglas–Peucker: drops points that lie within `toleranceM` metres of
 * the line through their neighbours, so straight stretches shrink to their
 * ends while every bend stays. Iterative, so long paths can't overflow the stack.
 */
export function simplifyPath(path: readonly GeoPoint[], toleranceM: number): GeoPoint[] {
  if (path.length <= 2) return [...path];
  const origin = path[0];
  const cos = Math.cos((origin.latitude * Math.PI) / 180);
  const xy = path.map((point) => ({
    x: ((point.longitude - origin.longitude) * Math.PI / 180) * 6_371_000 * cos,
    y: ((point.latitude - origin.latitude) * Math.PI / 180) * 6_371_000,
  }));
  const keep = new Uint8Array(path.length);
  keep[0] = 1;
  keep[path.length - 1] = 1;
  const stack: [number, number][] = [[0, path.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop() as [number, number];
    const a = xy[first];
    const b = xy[last];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    let farthest = -1;
    let farthestDistance = toleranceM;
    for (let index = first + 1; index < last; index += 1) {
      const p = xy[index];
      const distance = length === 0 ? Math.hypot(p.x - a.x, p.y - a.y) : Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / length;
      if (distance > farthestDistance) {
        farthest = index;
        farthestDistance = distance;
      }
    }
    if (farthest !== -1) {
      keep[farthest] = 1;
      stack.push([first, farthest], [farthest, last]);
    }
  }
  return path.filter((_, index) => keep[index] === 1);
}

/**
 * driver_routes.route_polyline as PostgREST sends it. A geometry column comes
 * back as GeoJSON (PostGIS casts geometry to json); hex EWKB is accepted too.
 */
export const routePathSchema = z.union([
  z.string(),
  z.object({ type: z.literal('LineString'), coordinates: z.array(z.array(z.number()).min(2)) }).passthrough(),
]).nullable().optional();

export function decodeRoutePath(value: z.infer<typeof routePathSchema>): GeoPoint[] | null {
  if (!value) return null;
  if (typeof value === 'string') return decodePostgisLine(value);
  const points = value.coordinates.map(([longitude, latitude]) => ({ latitude, longitude }));
  return points.length > 1 && points.every((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude)) ? points : null;
}

/**
 * EWKT for a road path, simplified with Douglas–Peucker so it stays within a
 * few metres of the road (Google paths can hold thousands of vertices). The
 * tolerance only grows if the path still has more than `maxPoints`.
 */
export function toLineEwkt(path: readonly GeoPoint[], maxPoints = 400): string | null {
  if (path.length < 2) return null;
  let tolerance = 3;
  let kept = simplifyPath(path, tolerance);
  while (kept.length > maxPoints) {
    tolerance *= 2;
    kept = simplifyPath(path, tolerance);
  }
  return `SRID=4326;LINESTRING(${kept.map((point) => `${point.longitude.toFixed(6)} ${point.latitude.toFixed(6)}`).join(', ')})`;
}

export function distanceBetweenPointsKm(origin: GeoPoint, destination: GeoPoint): number {
  const earthRadiusKm = 6_371;
  const toRadians = (degrees: number) => degrees * Math.PI / 180;
  const latitudeDelta = toRadians(destination.latitude - origin.latitude);
  const longitudeDelta = toRadians(destination.longitude - origin.longitude);
  const originLatitude = toRadians(origin.latitude);
  const destinationLatitude = toRadians(destination.latitude);
  const haversine = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(originLatitude) * Math.cos(destinationLatitude) * Math.sin(longitudeDelta / 2) ** 2;

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}
