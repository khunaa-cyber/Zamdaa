import { describe, expect, it } from 'vitest';

import type { DriverSummary } from '@/features/drivers/types';
import { doorDetourKm, explainRoute, matchRoutes, MAX_WALK_METERS, nearMisses, planDoorPickup, planRideAlong } from '../ride-along';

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
    expect(match.fareMnt).toBe(Math.round(800 * match.plan.rideKm));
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

describe('Dijkstra boarding search', () => {
  // Metres east/north of a point in central Ulaanbaatar.
  const at = (east: number, north: number) => ({ latitude: 47.91 + north / 111_320, longitude: 106.9 + east / 74_620 });
  // East along the bottom, up, then back west along the top: it passes the start twice.
  const loop = [at(0, 0), at(2000, 0), at(2000, 800), at(0, 800)];
  const start = at(300, 700); // 100 m from the top leg, 700 m from the bottom one
  const destination = at(1500, -200); // beside the bottom leg

  it('boards on the earlier pass when the nearest one heads away from the destination', () => {
    const plan = planRideAlong(loop, start, destination);
    expect(plan).not.toBeNull();
    expect(plan?.pickupAlongKm).toBeLessThan(0.5); // on the bottom leg, not the top one
    expect(plan?.walkFromDropoffMeters).toBeLessThan(300);
    expect(plan?.rideKm).toBeGreaterThan(1);
  });

  it('only boards where the passenger reaches the road before the car', () => {
    const straight = [at(0, 0), at(4000, 0)];
    const nearStartOfRoad = at(100, 400); // ~6 min walk to the road
    const far = at(3800, 100);
    expect(planRideAlong(straight, nearStartOfRoad, far, MAX_WALK_METERS, 30)).not.toBeNull();
    // The car is already past the walkable stretch.
    expect(planRideAlong(straight, nearStartOfRoad, far, MAX_WALK_METERS, 0)).toBeNull();
  });

  it('walks a little further to save a long walk at the end', () => {
    // The road bends away from the destination near its end.
    const bend = [at(0, 0), at(3000, 0), at(3000, -1500)];
    const plan = planRideAlong(bend, at(200, 100), at(3300, -200));
    expect(plan).not.toBeNull();
    expect(plan!.walkFromDropoffMeters).toBeLessThan(450);
  });
});

describe('door pickup on routes that allow a detour', () => {
  // ~1.8 km north of the avenue's west end: too far to walk (1.5 km limit), close enough to fetch.
  const farHome = { latitude: 47.931, longitude: 106.889 };

  it('uses request_ride\'s rule: out and back × 1.3, nothing within 120 m', () => {
    expect(doorDetourKm(100, 80)).toBe(0);
    expect(doorDetourKm(500, 0)).toBe(1.3);
    expect(doorDetourKm(500, 300)).toBe(2.08);
  });

  it('fetches the passenger at home when the driver allows the detour', () => {
    const plan = planDoorPickup(peaceAvenue, farHome, nearSquare, 6);
    expect(plan?.pickupAtDoor).toBe(true);
    expect(plan?.pickup).toEqual(farHome);
    expect(plan?.walkToPickupMeters).toBe(0);
    // ~1.8 km out and back × 1.3, plus ~150 m at the square end, also beyond 120 m.
    expect(plan?.detourKm).toBeGreaterThan(4.5);
    expect(plan?.detourKm).toBeLessThan(6);
    expect(plan?.dropoff).toEqual(nearSquare);
  });

  it('refuses a detour over the limit, a route with no detour, or the wrong way', () => {
    expect(planDoorPickup(peaceAvenue, farHome, nearSquare, 4)).toBeNull();
    expect(planDoorPickup(peaceAvenue, farHome, nearSquare, 0)).toBeNull();
    expect(planDoorPickup([...peaceAvenue].reverse(), farHome, nearSquare, 6)).toBeNull();
    // Both ends within 120 m of the path: walking is the plan, not a detour.
    const onAvenue = { latitude: 47.9152, longitude: 106.893 };
    const atSquare = { latitude: 47.9190, longitude: 106.9170 };
    expect(planDoorPickup(peaceAvenue, onAvenue, atSquare, 6)).toBeNull();
  });

  it('offers it in the list only when walking does not work, priced with the detour', () => {
    expect(matchRoutes([driver()], { from: farHome, to: nearSquare })).toHaveLength(0);
    const [match] = matchRoutes([driver({ maxDetourKm: 6 })], { from: farHome, to: nearSquare });
    expect(match.plan.pickupAtDoor).toBe(true);
    expect(match.driver.additionalDetourKm).toBe(match.plan.detourKm);
    // A walkable trip keeps the walking plan even on a detour route.
    const [walk] = matchRoutes([driver({ maxDetourKm: 6 })], { from: nearWestEnd, to: nearSquare });
    expect(walk.plan.pickupAtDoor).toBeUndefined();
  });
});
