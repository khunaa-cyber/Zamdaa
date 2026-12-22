import { beforeEach, describe, expect, it, vi } from 'vitest';

import { bookingFromRow, toEwkt, type DriverRemote, type DriverSnapshot, type RemoteBooking, type RemoteRoute } from '@/features/database/driver-repository';

import { getCurrentPoint } from '@/features/maps/google-maps-service';

import * as actions from '../actions';
import { placeLabel, projectToMap, toHistory, toLocalRoute, toLocalStatus, toRequestTemplate } from '../remote-mapping';
import { useDriverStore } from '../store';
import { startOfWeek, summarizeWeek } from '../logic';
import { calculatePassengerFare } from '@domain/engines/pricing';

// Hoisted by Vitest above the imports.
vi.mock('@/features/database/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));
vi.mock('@/features/maps/google-maps-service', () => ({
  hasGoogleMapsApiKey: () => false,
  searchPlaces: vi.fn(async () => []),
  getCurrentPoint: vi.fn(async () => ({ latitude: 47.9, longitude: 106.9 })),
}));

/** EWKB hex with SRID, as PostgREST returns geography columns. */
function ewkb(longitude: number, latitude: number): string {
  const buffer = new ArrayBuffer(25);
  const view = new DataView(buffer);
  view.setUint8(0, 1);
  view.setUint32(1, 0x20000001, true);
  view.setUint32(5, 4326, true);
  view.setFloat64(9, longitude, true);
  view.setFloat64(17, latitude, true);
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

const origin = { latitude: 47.9178, longitude: 106.8735 };
const square = { latitude: 47.9189, longitude: 106.9177 };

const route = (patch: Partial<RemoteRoute> = {}): RemoteRoute => ({
  id: 'route-1', origin, destination: square, path: null, departureTime: new Date(Date.now() + 30 * 60_000).toISOString(),
  isRecurring: false, totalSeats: 3, availableSeats: 1, maxDetourKm: 1.5, femaleOnly: false, status: 'published', ...patch,
});
const booking = (patch: Partial<RemoteBooking> = {}): RemoteBooking => ({
  id: 'b-1', routeId: 'route-1', passengerId: 'p-1', passengerName: 'Сараа Зорчигч', passengerGender: 'female', passengerRating: 4.7,
  pickup: { latitude: 47.918, longitude: 106.912 }, dropoff: { latitude: 47.915, longitude: 106.93 }, sharedKm: 2.3, detourKm: 0.4,
  status: 'REQUESTED', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), expiresAt: null, finalPriceMnt: null, ...patch,
});

describe('database ↔ driver mapping', () => {
  it('decodes PostGIS points and writes EWKT', () => {
    const row = bookingFromRow({
      id: 'b', route_id: 'r', passenger_id: 'p', pickup: ewkb(106.912, 47.918), dropoff: ewkb(106.93, 47.915),
      shared_km: '2.30', detour_km: 0.4, status: 'ACCEPTED', created_at: 'x', updated_at: 'x',
      profiles: [{ full_name: ' Сараа ', gender: 'female', rating_avg: '4.70' }],
    });
    expect(row.pickup?.latitude).toBeCloseTo(47.918, 5);
    expect([row.passengerName, row.passengerGender, row.passengerRating, row.sharedKm]).toEqual(['Сараа', 'female', 4.7, 2.3]);
    expect(toEwkt(square)).toBe('SRID=4326;POINT(106.917700 47.918900)');
  });

  it('projects Ulaanbaatar onto the stylised map and names places', () => {
    const xy = projectToMap(square);
    expect(xy.x).toBeGreaterThan(0.5);
    expect(xy.y).toBeGreaterThan(0.08);
    expect(projectToMap({ latitude: 40, longitude: 100 })).toEqual({ x: 0.08, y: 0.92 });
    expect(placeLabel(square)).toBe('Сүхбаатарын талбай');
    expect(placeLabel({ latitude: 47.925, longitude: 106.93 })).toMatch(/орчим$/);
  });

  it('maps statuses, routes, requests and history', () => {
    expect(['REQUESTED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map((status) => toLocalStatus(status as RemoteBooking['status'])))
      .toEqual(['pending', 'accepted', 'in_trip', 'done', 'declined']);
    expect(toLocalStatus('REJECTED')).toBe('declined');
    expect(toLocalStatus('EXPIRED')).toBe('expired');
    const local = toLocalRoute(route({ isRecurring: true }));
    expect(local.days).toEqual([1, 2, 3, 4, 5]);
    expect(local.oneOff).toBe(false);
    const request = toRequestTemplate(booking(), route());
    expect(request.pin).toBe('');
    expect(request.dropoffAt).toBeGreaterThan(request.pickupAt);
    const history = toHistory([route({ status: 'completed' })], [booking({ status: 'COMPLETED' }), booking({ id: 'b-2', status: 'CANCELLED' })]);
    expect(history[0]).toMatchObject({ passengers: 1, noShows: 1 });
    expect(history[0].earningsMnt).toBeGreaterThan(0);
  });

  it('places stops by their distance along a curved road path, not straight from the start', () => {
    // A U-shaped path: 2 km north, 1 km east, 2 km back south (5 km in all).
    const north = (km: number) => km * 0.009;
    const east = (km: number) => km * 0.01341;
    const at = (eastKm: number, northKm: number) => ({ latitude: origin.latitude + north(northKm), longitude: origin.longitude + east(eastKm) });
    const path = [at(0, 0), at(0, 2), at(1, 2), at(1, 0)];
    // Boards on the way up, gets off near the end: close to the start in a straight line.
    const request = toRequestTemplate(booking({ pickup: at(0, 1.5), dropoff: at(1, 0.2) }), route({ path }));
    expect(request.pickupAt).toBeCloseTo(0.3, 2);
    expect(request.dropoffAt).toBeCloseTo(0.96, 2);
  });
});

describe('driver actions against a fake database', () => {
  let snapshot: DriverSnapshot;
  const calls: string[] = [];
  const fake: DriverRemote = {
    fetchSnapshot: vi.fn(async () => structuredClone(snapshot)),
    createRoute: vi.fn(async (_driverId, input) => {
      calls.push(`create:${input.isRecurring ? 'recurring' : 'offer'}:${input.seats}`);
      const created = route({ id: 'route-new', destination: input.destination, totalSeats: input.seats, availableSeats: input.seats, departureTime: input.departureTime.toISOString() });
      snapshot.routes.push(created);
      return created;
    }),
    updateRoute: vi.fn(async (routeId, patch) => {
      calls.push(`route:${routeId}:${JSON.stringify(patch)}`);
      snapshot.routes = snapshot.routes.map((item) => (item.id === routeId ? { ...item, status: patch.status ?? item.status, availableSeats: patch.availableSeats ?? item.availableSeats } : item));
    }),
    setBookingStatus: vi.fn(async (bookingId, status, reason) => {
      calls.push(`booking:${bookingId}:${status}${reason ? `:${reason}` : ''}`);
      snapshot.bookings = snapshot.bookings.map((item) => (item.id === bookingId ? { ...item, status } : item));
    }),
    startRide: vi.fn(async (bookingId, pin) => {
      if (pin !== '1234') return { ok: false, attemptsLeft: 2 };
      calls.push(`start:${bookingId}`);
      snapshot.bookings = snapshot.bookings.map((item) => (item.id === bookingId ? { ...item, status: 'IN_PROGRESS' } : item));
      return { ok: true, attemptsLeft: 2 };
    }),
  };

  beforeEach(() => {
    calls.length = 0;
    snapshot = { routes: [route()], bookings: [booking(), booking({ id: 'b-2', passengerId: 'p-2', passengerName: 'Бат'})] };
    actions.setDriverRemote(fake);
    useDriverStore.getState().reset();
    useDriverStore.getState().connectRemote('driver-1');
  });

  it('loads the driver snapshot instead of demo data', async () => {
    expect(await actions.refreshDriverData()).toBe(true);
    const state = useDriverStore.getState();
    expect(state.source).toBe('supabase');
    expect(state.requests.map((request) => request.status)).toEqual(['pending', 'pending']);
    expect(state.offer?.routeId).toBe('route-1');
    state.setOnline(true);
    expect(useDriverStore.getState().requests).toHaveLength(2); // no synthetic passengers
  });

  it('accepts, declines and runs the trip with database writes', async () => {
    await actions.refreshDriverData();
    expect(await actions.acceptRequests(['b-1'])).toBe(1);
    await actions.declineRequests(['b-2']);
    expect(calls).toContain('booking:b-1:ACCEPTED');
    expect(calls).toContain('booking:b-2:REJECTED');
    // Seats are the database's job now: the app never writes available_seats.
    expect(calls.some((call) => call.includes('availableSeats'))).toBe(false);
    expect(actions.startTrip()).toBe(true);
    useDriverStore.getState().arriveAtStop('b-1:pickup');
    expect((await actions.verifyPickupPin('b-1:pickup', '1234')).ok).toBe(true);
    expect(calls).toContain('start:b-1');
    await actions.completeDropoff('b-1:dropoff');
    expect(calls).toContain('booking:b-1:COMPLETED');
    const entry = await actions.finishTrip();
    expect(entry?.passengers).toBe(1);
    expect(calls).toContain('route:route-1:{"status":"completed"}');
    expect(calls.filter((call) => call.startsWith('booking:b-2:'))).toEqual(['booking:b-2:REJECTED']);
  });

  it('plans the route again when a booking is accepted or cancelled, and the fares stay per km', async () => {
    snapshot.routes = [route({ availableSeats: 3 })];
    const planned = () => calls.filter((call) => call.startsWith('route:route-1:{"plannedPath"')).map((call) => (JSON.parse(call.slice('route:route-1:'.length)) as { plannedPath: unknown[] }).plannedPath);
    await actions.refreshDriverData();
    expect(planned()).toEqual([]);

    await actions.acceptRequests(['b-1']);
    await vi.waitFor(() => expect(planned()).toHaveLength(1));
    // Route start, b-1's pickup and drop-off, route end.
    expect(planned()[0]).toHaveLength(4);

    snapshot.bookings.push(booking({ id: 'b-3', passengerId: 'p-3', passengerName: 'Дорж', pickup: { latitude: 47.9179, longitude: 106.89 }, dropoff: { latitude: 47.9185, longitude: 106.905 }, sharedKm: 1.2 }));
    await actions.refreshDriverData();
    await actions.acceptRequests(['b-3']);
    await vi.waitFor(() => expect(planned()).toHaveLength(2));
    expect(planned()[1]).toHaveLength(6);

    // The passenger cancels: the next read plans the route for b-1 alone.
    snapshot.bookings = snapshot.bookings.map((item) => (item.id === 'b-3' ? { ...item, status: 'CANCELLED' } : item));
    await actions.refreshDriverData();
    await vi.waitFor(() => expect(planned()).toHaveLength(3));
    expect(planned()[2]).toEqual(planned()[0]);
    // Nothing changed: no new plan.
    await actions.refreshDriverData();
    expect(planned()).toHaveLength(3);

    // Re-ordering never moves a fare: 800₮ × the rider's own km (detours are free).
    const b1 = useDriverStore.getState().requests.find((request) => request.id === 'b-1');
    expect(calculatePassengerFare({ passengerCount: 1, sharedDistanceKm: b1?.sharedKm ?? 0, additionalDetourKm: b1?.detourKm ?? 0 }).farePerPassenger).toBe(1840);
  });

  it('drops a rider who cancels mid-trip and plans again for the others from the last stop when GPS fails', async () => {
    snapshot.routes = [route({ availableSeats: 3 })];
    snapshot.bookings.push(booking({ id: 'b-3', passengerId: 'p-3', pickup: { latitude: 47.9179, longitude: 106.89 }, dropoff: { latitude: 47.9185, longitude: 106.905 } }));
    await actions.refreshDriverData();
    await actions.acceptRequests(['b-1', 'b-3']);
    expect(actions.startTrip()).toBe(true);
    useDriverStore.getState().arriveAtStop('b-3:pickup');
    await actions.verifyPickupPin('b-3:pickup', '1234');

    vi.mocked(getCurrentPoint).mockRejectedValueOnce(new Error('denied'));
    snapshot.bookings = snapshot.bookings.map((item) => (item.id === 'b-1' ? { ...item, status: 'CANCELLED' } : item));
    await actions.refreshDriverData();
    expect(useDriverStore.getState().trip?.stops.map((stop) => stop.id)).toEqual(['b-3:pickup', 'b-3:dropoff']);
    // From b-3's pickup (the last stop served), through their drop-off, to the route's end.
    await vi.waitFor(() => expect(useDriverStore.getState().trip?.plannedPath).toEqual([{ latitude: 47.9179, longitude: 106.89 }, { latitude: 47.9185, longitude: 106.905 }, square]));
    await actions.completeDropoff('b-3:dropoff');
    expect((await actions.finishTrip())?.passengers).toBe(1);
  });

  it('clears the saved plan when the last rider cancels', async () => {
    await actions.refreshDriverData();
    await actions.acceptRequests(['b-1']);
    await vi.waitFor(() => expect(calls.some((call) => call.startsWith('route:route-1:{"plannedPath":['))).toBe(true));
    snapshot.bookings = snapshot.bookings.map((item) => (item.id === 'b-1' ? { ...item, status: 'CANCELLED' } : item));
    await actions.refreshDriverData();
    await vi.waitFor(() => expect(calls.at(-1)).toBe('route:route-1:{"plannedPath":null}'));
  });

  it('lets the server decide about the boarding code', async () => {
    await actions.refreshDriverData();
    await actions.acceptRequests(['b-1']);
    actions.startTrip();
    useDriverStore.getState().arriveAtStop('b-1:pickup');
    const stop = () => useDriverStore.getState().trip?.stops.find((item) => item.id === 'b-1:pickup');
    // The app has no code to show or compare.
    expect(useDriverStore.getState().requests.every((request) => request.pin === '')).toBe(true);
    expect(await actions.verifyPickupPin('b-1:pickup', '0000')).toEqual({ ok: false, attemptsLeft: 2 });
    expect(stop()).toMatchObject({ status: 'arrived', pinAttemptsLeft: 2 });
    // A lost connection is not a wrong code.
    vi.mocked(fake.startRide).mockRejectedValueOnce(new Error('offline'));
    expect(await actions.verifyPickupPin('b-1:pickup', '1234')).toEqual({ ok: false, attemptsLeft: 2, message: 'offline' });
    expect(stop()).toMatchObject({ status: 'arrived', pinAttemptsLeft: 2 });
    expect((await actions.verifyPickupPin('b-1:pickup', '1234')).ok).toBe(true);
    expect(stop()?.status).toBe('boarded');
  });

  it('tells a no-show apart from a driver who cancels', async () => {
    await actions.refreshDriverData();
    await actions.acceptRequests(['b-1', 'b-2']);
    actions.startTrip();
    useDriverStore.getState().arriveAtStop('b-1:pickup');
    await actions.markNoShow('b-1:pickup');
    expect(calls).toContain('booking:b-1:CANCELLED:no_show');
  });

  it('publishes a quick offer as a new database route', async () => {
    const result = await actions.publishOffer({ destination: 'Зайсан', waitMinutes: 10, seats: 2 });
    expect(result.ok).toBe(true);
    expect(calls[0]).toBe('create:offer:2');
    expect(useDriverStore.getState().offer?.routeId).toBe('route-new');
  });

  it('publishes from the real GPS position and refuses without one', async () => {
    await actions.publishOffer({ destination: 'Зайсан', waitMinutes: 10, seats: 2 });
    expect(vi.mocked(fake.createRoute).mock.lastCall?.[1].origin).toEqual({ latitude: 47.9, longitude: 106.9 });
    vi.mocked(getCurrentPoint).mockRejectedValueOnce(new Error('denied'));
    calls.length = 0;
    expect((await actions.publishOffer({ destination: 'Зайсан', waitMinutes: 10, seats: 2 })).ok).toBe(false);
    expect(calls).toEqual([]);
  });

  it('ignores passengers of an old offer that was never closed', async () => {
    snapshot.routes = [route({ departureTime: new Date(Date.now() - 6 * 24 * 3600_000).toISOString() })];
    await actions.refreshDriverData();
    expect(useDriverStore.getState().requests).toEqual([]);
  });

  it('leaves seat counts to the database when a passenger cancels', async () => {
    snapshot.bookings[1].status = 'CANCELLED';
    await actions.refreshDriverData();
    expect(calls).toEqual([]);
    expect(useDriverStore.getState().requests.map((request) => request.status)).toEqual(['pending', 'declined']);
  });

  it('uses the server deadline for a request', async () => {
    const deadline = new Date(Date.now() + 90_000).toISOString();
    snapshot.bookings[0].expiresAt = deadline;
    await actions.refreshDriverData();
    expect(useDriverStore.getState().requests[0].expiresAt).toBe(Date.parse(deadline));
  });

  it('counts only the requests the server accepted', async () => {
    await actions.refreshDriverData();
    vi.mocked(fake.setBookingStatus).mockRejectedValueOnce(new Error('Захиалгын төлөв өөрчилж чадсангүй: Сул суудал үлдээгүй байна.'));
    expect(await actions.acceptRequests(['b-1'])).toBe(0);
    expect(useDriverStore.getState().syncError).toMatch(/Сул суудал/);
  });

  it('shows the database error instead of failing silently', async () => {
    vi.mocked(fake.fetchSnapshot).mockRejectedValueOnce(new Error('Захиалга уншиж чадсангүй: permission denied'));
    expect(await actions.refreshDriverData()).toBe(false);
    expect(useDriverStore.getState().syncError).toMatch(/permission denied/);
  });
});

describe('trip history from completed bookings', () => {
  it('counts a recurring route that stays published for its next run', () => {
    const recurring = route({ id: 'r-rec', isRecurring: true, status: 'published' });
    const done = '2026-12-16T00:40:00.000Z';
    const history = toHistory([recurring], [
      booking({ id: 'b-1', routeId: 'r-rec', status: 'COMPLETED', updatedAt: done }),
      booking({ id: 'b-2', routeId: 'r-rec', status: 'COMPLETED', updatedAt: done }),
      booking({ id: 'b-3', routeId: 'r-rec', status: 'ACCEPTED', updatedAt: done }),
    ]);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ passengers: 2, dateIso: done });
    expect(history[0].earningsMnt).toBeGreaterThan(0);
  });

  it('splits the same route into one row per day', () => {
    const recurring = route({ id: 'r-rec', isRecurring: true });
    const history = toHistory([recurring], [
      booking({ id: 'b-1', routeId: 'r-rec', status: 'COMPLETED', updatedAt: '2026-12-15T00:30:00.000Z' }),
      booking({ id: 'b-2', routeId: 'r-rec', status: 'COMPLETED', updatedAt: '2026-12-16T00:30:00.000Z' }),
    ]);
    expect(history.map((entry) => entry.passengers)).toEqual([1, 1]);
    expect(new Set(history.map((entry) => entry.id)).size).toBe(2);
  });

  it('leaves a route nobody finished out of the history', () => {
    expect(toHistory([route({ status: 'completed' })], [booking({ status: 'CANCELLED' })])).toEqual([]);
  });
});

describe('weekly earnings', () => {
  it("adds this week's dated trips and ignores last week's", () => {
    const now = new Date('2026-12-16T12:00:00'); // Wednesday
    const entry = (id: string, dateIso: string | undefined, earningsMnt: number) => ({ id, dayIndex: 2, dateIso, label: '07:30 A → B', passengers: 1, noShows: 0, passengerKm: 5, vehicleKm: 10, earningsMnt, waitingFeeMnt: 0, co2Kg: null });
    const week = summarizeWeek([entry('old', '2026-12-09T09:00:00', 5000), entry('new', '2026-12-16T09:00:00', 3000), entry('demo', undefined, 1000)], now);
    expect(week.earningsMnt).toBe(4000);
    expect(week.trips).toBe(2);
  });

  it('starts the week on Monday', () => {
    expect(startOfWeek(new Date('2026-12-16T12:00:00')).getDate()).toBe(14);
    expect(startOfWeek(new Date('2026-12-20T12:00:00')).getDate()).toBe(14);
  });
});

describe('settled fares', () => {
  it("pays the driver the database's fare minus the 10% platform fee", () => {
    const history = toHistory([route({ id: 'r-1' })], [
      booking({ id: 'b-1', routeId: 'r-1', status: 'COMPLETED', finalPriceMnt: 1600 }),
      booking({ id: 'b-2', routeId: 'r-1', status: 'COMPLETED', finalPriceMnt: 1900 }),
    ]);
    expect(history[0]).toMatchObject({ earningsMnt: 1440 + 1710, settled: true, routeId: 'r-1' });
  });

  it('marks a run with an unpriced rider as estimated', () => {
    const history = toHistory([route({ id: 'r-1' })], [
      booking({ id: 'b-1', routeId: 'r-1', status: 'COMPLETED', finalPriceMnt: 1600 }),
      booking({ id: 'b-2', routeId: 'r-1', status: 'COMPLETED', finalPriceMnt: null }),
    ]);
    expect(history[0].settled).toBe(false);
    expect(history[0].earningsMnt).toBeGreaterThan(1440);
  });
});
