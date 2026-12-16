import { describe, expect, it, vi } from 'vitest';

import { isStale, passengerBookingFromRow, rideVehicleFromRows } from '@/features/database/booking-repository';
import { quoteTrip } from '@/features/demo/selectors';
import type { DriverSummary } from '@/features/drivers/types';
import { tripEconomics } from '@/features/driver/logic';
import { bookingDriver, createPin, detourKm, suggestDrivers } from '../live';

vi.mock('@/features/database/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));

const square = { latitude: 47.9189, longitude: 106.9177 };
const store = { latitude: 47.9157, longitude: 106.9055 };
const zaisan = { latitude: 47.887, longitude: 106.916 };

const driver = (id: string, route: DriverSummary['route']): DriverSummary => ({
  id, name: id, rating: 0, vehicle: '', plateNumber: '', availableSeats: 3, arrivalMinutes: 5, sharedDistanceKm: 1,
  additionalDetourKm: 1.5, completedTrips: 0, verified: false, sharedBy: 1, route,
});

/** A real `bookings` row shape; the driver closed the route, so RLS hides it. */
const row = {
  id: 'b', route_id: 'r', pickup: '', dropoff: '', shared_km: '4.20', detour_km: '0.35',
  status: 'COMPLETED', created_at: '2026-12-09T03:00:00Z', updated_at: '2026-12-09T03:30:00Z', driver_routes: null,
};

describe('live bookings', () => {
  it('has no detour on the same trip and a large one in the opposite direction', () => {
    expect(detourKm({ origin: square, destination: zaisan }, square, zaisan)).toBe(0);
    expect(detourKm({ origin: zaisan, destination: square }, square, zaisan)).toBeGreaterThan(8);
  });

  it('puts the taxi going the same way first', () => {
    const drivers = [driver('opposite', { origin: zaisan, destination: square }), driver('same', { origin: store, destination: zaisan })];
    const suggested = suggestDrivers(drivers, { pickup: square, dropoff: zaisan, distanceKm: 4.2049 });
    expect(suggested.map((item) => item.id)).toEqual(['same', 'opposite']);
    expect(suggested[0].sharedDistanceKm).toBe(4.2);
  });

  it('drops routes beyond the driver\'s own detour limit', () => {
    const drivers = [{ ...driver('opposite', { origin: zaisan, destination: square }), maxDetourKm: 5 }, { ...driver('same', { origin: store, destination: zaisan }), maxDetourKm: 5 }];
    expect(suggestDrivers(drivers, { pickup: square, dropoff: zaisan, distanceKm: 4.2 }).map((item) => item.id)).toEqual(['same']);
  });

  it('creates a four-digit code', () => {
    expect([createPin(() => 0), createPin(() => 0.99999)]).toEqual(['1000', '9999']);
  });

  it('treats a ride as abandoned 12 hours after its last change and departure', () => {
    const at = (time: string) => Date.parse(`2026-12-${time}:00Z`);
    const ride = (status: string, departure?: string) => passengerBookingFromRow({
      ...row, status,
      driver_routes: departure ? { origin: '', destination: '', departure_time: departure, total_seats: 4, available_seats: 3, profiles: null } : null,
    });
    expect(isStale(ride('ACCEPTED'), at('09T15:29'))).toBe(false);
    expect(isStale(ride('ACCEPTED'), at('09T15:30'))).toBe(true);
    expect(isStale(ride('IN_PROGRESS'), at('09T15:30'))).toBe(true);
    // Booked early for the next morning: still active until 12 hours after departure.
    expect(isStale(ride('ACCEPTED', '2026-12-10T00:00:00Z'), at('09T20:00'))).toBe(false);
    expect(isStale(ride('ACCEPTED', '2026-12-10T00:00:00Z'), at('10T12:00'))).toBe(true);
    expect(isStale(ride('COMPLETED'), at('20T00:00'))).toBe(false);
  });

  it('treats an unanswered request as stale only after its deadline', () => {
    const request = passengerBookingFromRow({ ...row, status: 'REQUESTED', expires_at: '2026-12-09T03:03:00Z' });
    expect(isStale(request, Date.parse('2026-12-09T03:02:59Z'))).toBe(false);
    expect(isStale(request, Date.parse('2026-12-09T03:03:00Z'))).toBe(true);
  });

  it('reads who cancelled, also on rows from before the reason existed', () => {
    expect(passengerBookingFromRow({ ...row, status: 'CANCELLED', cancel_reason: 'no_show' }).cancelReason).toBe('no_show');
    expect(passengerBookingFromRow({ ...row, status: 'CANCELLED' }).cancelReason).toBeNull();
  });

  it('shows a car only when its plate is known', () => {
    expect(rideVehicleFromRows([{ vehicle_model: ' Toyota Prius ', vehicle_plate: '1234УБА' }])).toEqual({ model: 'Toyota Prius', plate: '1234УБА' });
    expect(rideVehicleFromRows([{ vehicle_model: 'Toyota Prius', vehicle_plate: null }])).toBeNull();
    expect(rideVehicleFromRows([])).toBeNull();
  });

  it('reads a finished booking and shows the passenger the fare the driver sees', () => {
    const booking = passengerBookingFromRow(row, '4821');
    expect(booking).toMatchObject({ sharedKm: 4.2, detourKm: 0.35, pin: '4821', route: null });
    const driverSide = tripEconomics(6, [{ id: 'b', sharedKm: 4.2, detourKm: 0.35 }]).shares[0].fareMnt;
    expect(quoteTrip(bookingDriver(booking)).farePerPassenger).toBe(driverSide);
  });
});
