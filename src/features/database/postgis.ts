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
 * EWKT for a road path, thinned to at most `maxPoints` (Google paths can hold
 * thousands of vertices). The first and last points are always kept.
 */
export function toLineEwkt(path: readonly GeoPoint[], maxPoints = 200): string | null {
  if (path.length < 2) return null;
  const step = Math.max(1, Math.ceil((path.length - 1) / (maxPoints - 1)));
  const kept = path.filter((_, index) => index % step === 0);
  if (kept[kept.length - 1] !== path[path.length - 1]) kept.push(path[path.length - 1]);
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
