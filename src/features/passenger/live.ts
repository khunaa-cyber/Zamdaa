import type { PassengerBooking } from '@/features/database/booking-repository';
import { distanceBetweenPointsKm } from '@/features/database/postgis';
import type { DriverSummary } from '@/features/drivers/types';
import type { GeoPoint } from '@/features/maps/types';

/** Straight-line distance → approximate road distance (same factor as the driver side). */
const ROAD_FACTOR = 1.3;

export const roundKm = (km: number) => Math.round(km * 100) / 100;

/** Extra kilometres a driver travels to pick up and drop off this passenger. */
export function detourKm(route: { origin: GeoPoint; destination: GeoPoint }, pickup: GeoPoint, dropoff: GeoPoint): number {
  const via = distanceBetweenPointsKm(route.origin, pickup) + distanceBetweenPointsKm(pickup, dropoff) + distanceBetweenPointsKm(dropoff, route.destination);
  return roundKm(Math.max(0, via - distanceBetweenPointsKm(route.origin, route.destination)) * ROAD_FACTOR);
}

/**
 * Fits each published route to the passenger's trip; the smallest detour comes
 * first. Routes the driver would have to leave by more than their own limit are
 * dropped, because the server (request_ride) refuses them anyway.
 */
export function suggestDrivers(drivers: readonly DriverSummary[], trip: { pickup: GeoPoint; dropoff: GeoPoint; distanceKm: number }): DriverSummary[] {
  return drivers
    .map((driver) => ({
      ...driver,
      sharedDistanceKm: roundKm(trip.distanceKm),
      additionalDetourKm: driver.route ? detourKm(driver.route, trip.pickup, trip.dropoff) : driver.additionalDetourKm,
    }))
    .filter((driver) => driver.maxDetourKm === undefined || driver.additionalDetourKm <= driver.maxDetourKm)
    .sort((a, b) => a.additionalDetourKm - b.additionalDetourKm || a.arrivalMinutes - b.arrivalMinutes);
}

/** Four digits the passenger shows when boarding. */
export function createPin(random = Math.random): string {
  return String(1000 + Math.floor(random() * 9000));
}

/** The driver of a booking in the shape the fare and payment screens use. */
export function bookingDriver(booking: PassengerBooking): DriverSummary {
  return {
    id: booking.routeId,
    name: booking.route?.driverName ?? 'Жолооч',
    rating: booking.route?.driverRating ?? 0,
    vehicle: '',
    plateNumber: '',
    availableSeats: 0,
    arrivalMinutes: 0,
    sharedDistanceKm: booking.sharedKm ?? (booking.pickup && booking.dropoff ? roundKm(distanceBetweenPointsKm(booking.pickup, booking.dropoff) * ROAD_FACTOR) : 0),
    additionalDetourKm: booking.detourKm,
    completedTrips: 0,
    verified: booking.route?.driverVerified ?? false,
    sharedBy: booking.route?.seatsTaken ?? 1,
  };
}
