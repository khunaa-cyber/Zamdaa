import type { BookingStatus } from '@domain/state-machines/booking';

import { distanceBetweenPointsKm } from '../database/postgis';
import type { GeoPoint, PlaceSuggestion } from '../maps/types';
import type { DepartureOption } from './fixtures';

export const rideSteps = ['Хайж байна', 'Жолооч олдлоо', 'Ойртож байна', 'Суулаа', 'Хүрлээ'] as const;

/** Maps the booking state machine onto the 5-step tracker shown to the passenger. */
export function rideStepIndex(status: BookingStatus): number {
  switch (status) {
    case 'REQUESTED':
      return 0;
    case 'ACCEPTED':
      return 1;
    case 'DRIVER_ARRIVING':
      return 2;
    case 'DRIVER_ARRIVED':
    case 'PIN_VERIFIED':
    case 'IN_PROGRESS':
      return 3;
    case 'COMPLETED':
      return 4;
    default:
      return 0;
  }
}

export function rideStatusLabel(status: BookingStatus): string {
  switch (status) {
    case 'DRIVER_ARRIVED':
      return 'Жолооч ирсэн';
    case 'IN_PROGRESS':
    case 'PIN_VERIFIED':
      return 'Аялж байна';
    case 'CANCELLED':
      return 'Цуцлагдсан';
    default:
      return 'Захиалагдсан';
  }
}

export function formatMnt(value: number): string {
  return `₮${Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export function formatBookingTime(date: Date): string {
  const pad = (value: number) => value.toString().padStart(2, '0');
  return `${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Clock time (HH:MM) for a departure choice, relative to now. */
export function departureTimeFor(option: DepartureOption, now = new Date()): string {
  const minutes = option === 'Одоо' ? 0 : option === '+30 мин' ? 30 : 60;
  const time = new Date(now.getTime() + minutes * 60_000);
  return `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`;
}

export function walkingMinutes(meters: number): number {
  return Math.max(1, Math.round(meters / 80));
}

/** Total distance along a list of stops, in order. */
export function lineDistanceKm(stops: readonly PlaceSuggestion[]): number {
  let total = 0;
  for (let index = 1; index < stops.length; index += 1) {
    total += distanceBetweenPointsKm(stops[index - 1].location, stops[index].location);
  }
  return total;
}

/** A place for a coordinate the passenger tapped on the map. */
export function placeFromPoint(point: GeoPoint): PlaceSuggestion {
  const label = `${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`;
  return { id: `pin-${label}`, name: label, address: 'Газрын зураг дээр сонгосон', location: point };
}

/** Position at fraction `progress` (0..1) along a polyline; used for the simulated car. */
export function pointAlongPath(path: readonly GeoPoint[], progress: number): GeoPoint | null {
  if (path.length === 0) return null;
  if (path.length === 1) return path[0];
  const clamped = Math.min(1, Math.max(0, progress));
  const lengths: number[] = [];
  let total = 0;
  for (let index = 1; index < path.length; index += 1) {
    const length = distanceBetweenPointsKm(path[index - 1], path[index]);
    lengths.push(length);
    total += length;
  }
  if (total === 0) return path[0];
  let remaining = clamped * total;
  for (let index = 0; index < lengths.length; index += 1) {
    if (remaining <= lengths[index]) {
      const ratio = lengths[index] === 0 ? 0 : remaining / lengths[index];
      const from = path[index];
      const to = path[index + 1];
      return { latitude: from.latitude + (to.latitude - from.latitude) * ratio, longitude: from.longitude + (to.longitude - from.longitude) * ratio };
    }
    remaining -= lengths[index];
  }
  return path[path.length - 1];
}

/** Demo approach path for the driver: starts ~1.5 km north-west of the pickup. */
export function demoApproachPath(pickup: GeoPoint): GeoPoint[] {
  const start = { latitude: pickup.latitude + 0.011, longitude: pickup.longitude - 0.012 };
  return [start, { latitude: start.latitude, longitude: pickup.longitude }, pickup];
}
