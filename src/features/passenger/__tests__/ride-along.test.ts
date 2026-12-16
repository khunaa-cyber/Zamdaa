import { describe, expect, it } from 'vitest';

import type { DriverSummary } from '@/features/drivers/types';
import { explainRoute, matchRoutes, nearMisses, planRideAlong } from '../ride-along';

// Энхтайваны өргөн чөлөө, west → east, and the State Department Store → Sükhbaatar Square.
const peaceAvenue = [
  { latitude: 47.9145, longitude: 106.885 },
  { latitude: 47.915, longitude: 106.9016 },
  { latitude: 47.9189, longitude: 106.9177 },
];
const nearWestEnd = { latitude: 47.9162, longitude: 106.889 }; // ~200 m north of the avenue
const nearSquare = { latitude: 47.9200, longitude: 106.9165 }; // ~150 m from the end

const driver = (patch: Partial<DriverSummary> = {}): DriverSummary => ({
  id: 'route-1', name: 'Бат', rating: 4.8, vehicle: '', plateNumber: '', availableSeats: 2, arrivalMinutes: 10,
  sharedDistanceKm: 0, additionalDetourKm: 0, completedTrips: 0, verified: true, sharedBy: 1, path: peaceAvenue, ...patch,
});

describe('planRideAlong', () => {
  it('walks to the nearest point on the route and gets off near the destination', () => {
    const plan = planRideAlong(peaceAvenue, nearWestEnd, nearSquare);
    expect(plan).not.toBeNull();
    expect(plan?.walkToPickupMeters).toBeGreaterThan(150);
    expect(plan?.walkToPickupMeters).toBeLessThan(350);
    expect(plan?.walkFromDropoffMeters).toBeLessThan(300);
    expect(plan?.rideKm).toBeGreaterThan(2);
    expect(plan?.rideKm).toBeLessThan(2.6);
    expect(plan?.ridePath[0]).toEqual(plan?.pickup);
    expect(plan?.ridePath.at(-1)).toEqual(plan?.dropoff);
  });

  it('refuses a route going the other way', () => {
    expect(planRideAlong([...peaceAvenue].reverse(), nearWestEnd, nearSquare)).toBeNull();
  });

  it('refuses a route that passes too far away', () => {
    const farNorth = { latitude: 47.935, longitude: 106.889 };
    expect(planRideAlong(peaceAvenue, farNorth, nearSquare)).toBeNull();
  });

  it('refuses a ride shorter than the walk it saves', () => {
    const a = { latitude: 47.9152, longitude: 106.9000 };
    const b = { latitude: 47.9153, longitude: 106.9040 };
    expect(planRideAlong(peaceAvenue, a, b)).toBeNull();
  });
});

describe('matchRoutes', () => {
  it('prices the ride along the route with no detour', () => {
    const [match] = matchRoutes([driver()], { from: nearWestEnd, to: nearSquare });
    expect(match.driver.additionalDetourKm).toBe(0);
    expect(match.fareMnt).toBeGreaterThan(0);
    expect(match.fareMnt % 100).toBe(0);
    expect(match.carAtPickupMinutes).toBeGreaterThanOrEqual(10);
  });

  it('drops a car that reaches the pickup before the passenger can walk there', () => {
    expect(matchRoutes([driver({ arrivalMinutes: 0, path: [{ latitude: 47.9200, longitude: 106.889 }, ...peaceAvenue.slice(1)] })], { from: { latitude: 47.9105, longitude: 106.886 }, to: nearSquare })).toHaveLength(0);
  });

  it('puts the route with less walking first', () => {
    const close = driver({ id: 'close' });
    const shifted = driver({ id: 'far', path: peaceAvenue.map((point) => ({ ...point, latitude: point.latitude - 0.002 })) });
    expect(matchRoutes([shifted, close], { from: nearWestEnd, to: nearSquare }).map((match) => match.driver.id)).toEqual(['close', 'far']);
  });

  it('falls back to a straight line for routes saved without a path', () => {
    const legacy = driver({ path: undefined, route: { origin: peaceAvenue[0], destination: peaceAvenue[2] } });
    expect(matchRoutes([legacy], { from: nearWestEnd, to: nearSquare })).toHaveLength(1);
  });
});

describe('why a route does not fit', () => {
  it('names a route going the other way', () => {
    const reverse = driver({ path: [...peaceAvenue].reverse() });
    expect(explainRoute(reverse, { from: nearWestEnd, to: nearSquare })?.reason.kind).toBe('wrong_way');
  });

  it('says how far a passing route is', () => {
    const north = driver({ path: peaceAvenue.map((point) => ({ ...point, latitude: point.latitude + 0.02 })) });
    const why = explainRoute(north, { from: nearWestEnd, to: nearSquare });
    expect(why?.reason.kind).toBe('too_far');
    expect(why?.walkMeters).toBeGreaterThan(3000);
  });

  it('lists the closest misses first', () => {
    const near = driver({ id: 'near', path: [...peaceAvenue].reverse() });
    const far = driver({ id: 'far', path: peaceAvenue.map((point) => ({ ...point, latitude: point.latitude + 0.05 })) });
    expect(nearMisses([far, near], { from: nearWestEnd, to: nearSquare }).map((miss) => miss.driver.id)).toEqual(['near', 'far']);
  });
});
