import { beforeEach, describe, expect, it, vi } from 'vitest';

// The request goes to the database through request_ride; the test plays the server.
const rpc = vi.fn();
vi.mock('@/features/database/supabase', () => ({ supabase: { rpc }, isSupabaseConfigured: false }));
vi.mock('@/features/maps/google-maps-service', () => ({ getCurrentPoint: vi.fn(), searchPlaces: vi.fn(async () => []), computeRoute: vi.fn() }));

const { calculateDemoFare, calculateTripImpactKg, quoteTrip } = await import('@/features/demo/selectors');
const { useDemoStore } = await import('@/features/demo/store');
const { getAvailableDrivers } = await import('@/features/demo/service');
const { createBooking } = await import('@/features/database/booking-repository');
const { useDriverStore } = await import('@/features/driver/store');
const { estimateDemoRoute } = await import('@/features/maps/demo-places');
const { bookingStatusCard } = await import('../booking-status');
const { matchRoutes } = await import('../ride-along');
const { previewTrip } = await import('../trip-search');
const { hasTripToPay } = await import('../trip-to-pay');

/**
 * The passenger's main path, step by step, on the same functions the screens
 * call: destination → route and price → drivers → request → driver accepts →
 * payment → receipt. Rendering is not covered (no React Native test renderer).
 */
describe('main ride flow', () => {
  beforeEach(() => {
    rpc.mockReset();
    useDemoStore.getState().resetDemo();
    useDriverStore.getState().reset();
  });

  it('goes from a typed destination to a receipt', async () => {
    // Drivers on the demo map; the passenger's trip runs along the first one's path.
    const { drivers, source } = await getAvailableDrivers(false);
    expect(source).toBe('demo');
    const path = drivers[0].path ?? [];
    const pickup = { id: 'p', name: 'Эхлэл', address: '', location: path[0] };
    const destination = { id: 'd', name: 'Очих газар', address: '', location: path[path.length - 1] };

    // 1. Typing the destination previews it before it is confirmed.
    const trip = previewTrip({ pickup, destination: null }, { field: 'destination', text: 'Очих' }, destination);
    expect(trip.destination?.location).toEqual(destination.location);

    // 2. Route and an estimated fare for it.
    const route = estimateDemoRoute(pickup.location, destination.location);
    expect(route.distanceKm).toBeGreaterThan(0.5);
    const estimate = calculateDemoFare(route.distanceKm).farePerPassenger;
    // 800₮ for each km, in whole tögrögs.
    expect(estimate).toBe(Math.round(800 * route.distanceKm));

    // 3. Drivers whose route passes the trip.
    const matches = matchRoutes(drivers, { from: pickup.location, to: destination.location });
    expect(matches.length).toBeGreaterThan(0);
    const chosen = matches[0];

    // 4. The request goes to the server with points on the driver's path.
    rpc.mockResolvedValueOnce({ data: { id: 'booking-1' }, error: null });
    const bookingId = await createBooking({ routeId: chosen.driver.id, pickup: chosen.plan.pickup, dropoff: chosen.plan.dropoff, sharedKm: chosen.plan.rideKm });
    expect(bookingId).toBe('booking-1');
    expect(rpc).toHaveBeenCalledWith('request_ride', expect.objectContaining({ p_route_id: chosen.driver.id }));
    const waiting = bookingStatusCard({ status: 'REQUESTED', cancelReason: null, updatedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 180_000).toISOString(), route: { driverName: chosen.driver.name } });
    expect(waiting).toMatchObject({ tone: 'waiting', action: 'open' });

    // 5. The driver accepts (the driver app's store, demo requests).
    const driverStore = useDriverStore.getState();
    driverStore.setOnline(true, Date.now());
    const request = useDriverStore.getState().requests.find((item) => item.status === 'pending');
    expect(request).toBeDefined();
    expect(useDriverStore.getState().acceptRequest(request?.id as string)).toBe(true);
    const accepted = bookingStatusCard({ status: 'ACCEPTED', cancelReason: null, updatedAt: new Date().toISOString(), expiresAt: null, route: { driverName: chosen.driver.name } });
    expect(accepted).toMatchObject({ tone: 'good', actionLabel: 'Суух код, машин харах' });

    // 6. Payment: the ride's driver is known, so there is a real trip to pay.
    useDemoStore.getState().selectDriver(chosen.driver);
    expect(hasTripToPay('signedIn', useDemoStore.getState().selectedDriver?.id ?? null)).toBe(true);
    const quote = quoteTrip(chosen.driver);
    expect(quote.farePerPassenger).toBe(chosen.fareMnt);
    expect(quote.driverSharePerPassenger + quote.platformFeePerPassenger).toBe(quote.farePerPassenger);
    useDemoStore.getState().completePayment();
    expect(useDemoStore.getState().paymentCompleted).toBe(true);

    // 7. Receipt: CO₂ from the survey answer; replacing a taxi saves, walking would not.
    expect(calculateTripImpactKg('taxi', quote.distanceKm, quote.detourKm)).toBeGreaterThan(0);
    expect(calculateTripImpactKg('walking', quote.distanceKm, quote.detourKm)).toBeLessThanOrEqual(0);
  });

  it('tells the passenger in Mongolian when the server refuses the request', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'Not on route' } });
    await expect(createBooking({ routeId: 'r', pickup: { latitude: 47.9, longitude: 106.9 }, dropoff: { latitude: 47.91, longitude: 106.92 }, sharedKm: 1 }))
      .rejects.toThrow('Авах, буух цэг жолоочийн замаас хэт хол байна');
  });
});
