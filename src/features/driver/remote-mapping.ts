import { PRICING_PARAMETERS } from '@domain/engines/pricing';

import type { BookingStatus, RemoteBooking, RemoteRoute } from '@/features/database/driver-repository';
import { demoPlaces, haversineKm } from '@/features/maps/demo-places';
import type { GeoPoint } from '@/features/maps/types';
import { positionAlongPath } from '@/features/passenger/ride-along';

import type { HistoryEntry, MapXY, RecurringRoute, RequestTemplate, Weekday } from './fixtures';
import { AVERAGE_SPEED_KMH, tripEconomics, weekdayOf } from './logic';

/** Ulaanbaatar box drawn by the stylised driver map. */
const BOX = { west: 106.8, east: 106.95, north: 47.97, south: 47.88 };
const ROAD_FACTOR = 1.3;
const WORKDAYS: Weekday[] = [1, 2, 3, 4, 5];
const UB_CENTER: GeoPoint = { latitude: 47.9184, longitude: 106.9177 };

export type RequestStatusLocal = 'pending' | 'accepted' | 'declined' | 'expired' | 'in_trip' | 'done';

export function projectToMap(point: GeoPoint | null): MapXY {
  if (!point) return { x: 0.5, y: 0.5 };
  const clamp = (value: number) => Math.min(0.92, Math.max(0.08, value));
  return {
    x: clamp(0.08 + ((point.longitude - BOX.west) / (BOX.east - BOX.west)) * 0.84),
    y: clamp(0.08 + ((BOX.north - point.latitude) / (BOX.north - BOX.south)) * 0.84),
  };
}

/** Nearest known place as a readable label ("Сүхбаатарын талбай орчим"). */
export function placeLabel(point: GeoPoint | null): string {
  if (!point) return 'Байршил тодорхойгүй';
  const nearest = [...demoPlaces].sort((a, b) => haversineKm(a.location, point) - haversineKm(b.location, point))[0];
  return haversineKm(nearest.location, point) < 0.4 ? nearest.name : `${nearest.name} орчим`;
}

export function roadKm(a: GeoPoint | null, b: GeoPoint | null, fallback: number): number {
  if (!a || !b) return fallback;
  return Math.max(0.5, Math.round(haversineKm(a, b) * ROAD_FACTOR * 10) / 10);
}

function clock(iso: string): string {
  const date = new Date(iso);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function toLocalRoute(route: RemoteRoute): RecurringRoute {
  return {
    id: route.id,
    from: placeLabel(route.origin),
    to: placeLabel(route.destination),
    departureTime: clock(route.departureTime),
    // The schema stores only is_recurring, not weekdays: recurring routes run Monday–Friday.
    days: route.isRecurring ? WORKDAYS : [weekdayOf(new Date(route.departureTime))],
    routeKm: roadKm(route.origin, route.destination, 12),
    seats: route.totalSeats,
    availableSeats: route.availableSeats,
    maxDetourKm: route.maxDetourKm,
    active: route.status === 'published',
    oneOff: !route.isRecurring,
    fromGeo: route.origin ?? undefined,
    toGeo: route.destination ?? undefined,
    path: route.path ?? undefined,
    remote: { origin: route.origin, destination: route.destination, departureIso: route.departureTime, femaleOnly: route.femaleOnly },
  };
}

export function toLocalStatus(status: BookingStatus): RequestStatusLocal {
  switch (status) {
    case 'REQUESTED': return 'pending';
    case 'ACCEPTED': return 'accepted';
    case 'IN_PROGRESS': return 'in_trip';
    case 'COMPLETED': return 'done';
    case 'CANCELLED': return 'declined';
    case 'REJECTED': return 'declined';
    case 'EXPIRED': return 'expired';
  }
}

export function toRequestTemplate(booking: RemoteBooking, route: RemoteRoute): RequestTemplate {
  const sharedKm = booking.sharedKm ?? roadKm(booking.pickup, booking.dropoff, 5);
  const detourKm = booking.detourKm ?? 0.5;
  const routeKm = roadKm(route.origin, route.destination, 12);
  // Stops lie on the driver's road path, so their order is their place along it.
  // Routes saved without a path fall back to the straight distance from the start.
  const along = (point: GeoPoint | null) => {
    const onPath = route.path && point ? positionAlongPath(route.path, point) : null;
    if (onPath !== null) return onPath;
    return route.origin && point ? Math.min(1, roadKm(route.origin, point, 0) / Math.max(routeKm, 0.5)) : 0.5;
  };
  return {
    id: booking.id,
    passengerName: booking.passengerName,
    gender: booking.passengerGender ?? 'male',
    rating: Math.round(booking.passengerRating * 10) / 10,
    trips: 0,
    pickup: placeLabel(booking.pickup),
    dropoff: placeLabel(booking.dropoff),
    sharedKm,
    detourKm,
    extraMinutes: Math.max(1, Math.round((detourKm / AVERAGE_SPEED_KMH) * 60)),
    pickupAt: along(booking.pickup),
    dropoffAt: Math.max(along(booking.dropoff), along(booking.pickup) + 0.01),
    // The driver never receives the code; the server checks it (start_ride).
    pin: '',
    luggage: false,
    stopDistanceKm: route.origin && booking.pickup ? Math.round(haversineKm(route.origin, booking.pickup) * 10) / 10 : 0,
    pickupXY: projectToMap(booking.pickup),
    dropoffXY: projectToMap(booking.dropoff),
    pickupGeo: booking.pickup ?? route.origin ?? UB_CENTER,
    dropoffGeo: booking.dropoff ?? route.destination ?? UB_CENTER,
    phoneTail: '••',
  };
}

function localDay(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/**
 * One history row per route per day, built from the passengers the driver
 * actually dropped off. A recurring route stays published for its next run,
 * so its status can't say whether a trip happened; the bookings can.
 */
export function toHistory(routes: readonly RemoteRoute[], bookings: readonly RemoteBooking[]): HistoryEntry[] {
  const byId = new Map(routes.map((route) => [route.id, route]));
  const runs = new Map<string, { route: RemoteRoute; riders: RemoteBooking[]; finishedAt: string }>();
  for (const booking of bookings) {
    const route = byId.get(booking.routeId);
    if (!route || booking.status !== 'COMPLETED') continue;
    const key = `${route.id}:${localDay(booking.updatedAt)}`;
    const run = runs.get(key) ?? { route, riders: [], finishedAt: booking.updatedAt };
    run.riders.push(booking);
    if (Date.parse(booking.updatedAt) > Date.parse(run.finishedAt)) run.finishedAt = booking.updatedAt;
    runs.set(key, run);
  }
  return [...runs.entries()]
    .sort(([, a], [, b]) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt))
    .map(([key, { route, riders: completed, finishedAt }]) => {
      const day = localDay(finishedAt);
      const noShows = bookings.filter((booking) => booking.routeId === route.id && booking.status === 'CANCELLED' && localDay(booking.updatedAt) === day).length;
      const riders = completed.map((booking) => toRequestTemplate(booking, route));
      const routeKm = roadKm(route.origin, route.destination, 12);
      const economics = tripEconomics(routeKm, riders);
      // The database's settled fare wins; the app's estimate only fills rows it has not priced.
      const earningsMnt = completed.reduce((sum, booking) => {
        if (booking.finalPriceMnt !== null) return sum + booking.finalPriceMnt - Math.round(booking.finalPriceMnt * PRICING_PARAMETERS.platformFeeRate);
        return sum + (economics.shares.find((share) => share.id === booking.id)?.driverShareMnt ?? 0);
      }, 0);
      return {
        id: key,
        routeId: route.id,
        settled: completed.every((booking) => booking.finalPriceMnt !== null),
        dayIndex: weekdayOf(new Date(finishedAt)) - 1,
        dateIso: finishedAt,
        label: `${clock(route.departureTime)} ${placeLabel(route.origin)} → ${placeLabel(route.destination)}`,
        passengers: riders.length,
        noShows,
        passengerKm: riders.reduce((sum, rider) => sum + rider.sharedKm, 0),
        vehicleKm: Math.round((routeKm + riders.reduce((sum, rider) => sum + rider.detourKm, 0)) * 10) / 10,
        earningsMnt,
        waitingFeeMnt: 0,
        co2Kg: null,
      };
    });
}
