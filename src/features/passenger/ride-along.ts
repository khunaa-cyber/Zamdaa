import { quoteTrip } from '@/features/demo/selectors';
import type { DriverSummary } from '@/features/drivers/types';
import type { GeoPoint } from '@/features/maps/types';

/**
 * Driver-first rides: a driver's route never changes. The passenger walks to
 * the nearest point on it, rides, gets off at the point nearest their
 * destination further along, and walks the rest.
 */

/** Furthest the passenger is asked to walk to the route, and from it. */
export const MAX_WALK_METERS = 1_500;
/** City streets are not straight lines: walking distance ≈ 1.25 × straight line. */
const WALK_FACTOR = 1.25;
const WALK_SPEED_KMH = 4.8;
/** Average UB driving speed, the same as the driver side (logic.ts). */
const DRIVE_SPEED_KMH = 22;
/** Walking to and from the route may be at most this share of walking the whole way. */
const MAX_WALK_SHARE = 0.7;
/** Below this the ride is not worth taking: walking is as fast. */
const MIN_RIDE_KM = 0.5;

export type RideAlongPlan = {
  /** Where to meet the car: a point on the driver's path, so request_ride accepts it. */
  pickup: GeoPoint;
  /** Where to get off, on the driver's path. */
  dropoff: GeoPoint;
  walkToPickupMeters: number;
  walkToPickupMinutes: number;
  walkFromDropoffMeters: number;
  walkFromDropoffMinutes: number;
  rideKm: number;
  rideMinutes: number;
  /** Distance the car drives from its start to the pickup point. */
  pickupAlongKm: number;
  /** Part of the path the passenger rides, for drawing it. */
  ridePath: GeoPoint[];
};

type Projection = { point: GeoPoint; distanceM: number; alongM: number; segment: number };

const EARTH_M = 6_371_000;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Local flat projection in metres around `origin`: exact enough for a city. */
function toXY(point: GeoPoint, origin: GeoPoint): { x: number; y: number } {
  return {
    x: rad(point.longitude - origin.longitude) * EARTH_M * Math.cos(rad(origin.latitude)),
    y: rad(point.latitude - origin.latitude) * EARTH_M,
  };
}

function fromXY(xy: { x: number; y: number }, origin: GeoPoint): GeoPoint {
  return {
    latitude: origin.latitude + (xy.y / EARTH_M) * (180 / Math.PI),
    longitude: origin.longitude + (xy.x / (EARTH_M * Math.cos(rad(origin.latitude)))) * (180 / Math.PI),
  };
}

function segmentLengths(path: readonly GeoPoint[], origin: GeoPoint): number[] {
  const lengths: number[] = [];
  for (let index = 1; index < path.length; index += 1) {
    const a = toXY(path[index - 1], origin);
    const b = toXY(path[index], origin);
    lengths.push(Math.hypot(b.x - a.x, b.y - a.y));
  }
  return lengths;
}

/** Nearest point on the path to `target` among points at least `minAlongM` along it. */
function project(path: readonly GeoPoint[], lengths: readonly number[], target: GeoPoint, minAlongM = 0): Projection | null {
  const origin = path[0];
  const t = toXY(target, origin);
  let best: Projection | null = null;
  let along = 0;
  for (let index = 1; index < path.length; index += 1) {
    const length = lengths[index - 1];
    const a = toXY(path[index - 1], origin);
    const b = toXY(path[index], origin);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    let ratio = length > 0 ? ((t.x - a.x) * dx + (t.y - a.y) * dy) / (length * length) : 0;
    ratio = Math.min(1, Math.max(0, ratio));
    // Respect the order: the drop-off must come after the pickup.
    if (along + ratio * length < minAlongM) ratio = length > 0 ? Math.min(1, (minAlongM - along) / length) : 1;
    const alongM = along + ratio * length;
    if (alongM >= minAlongM) {
      const x = a.x + ratio * dx;
      const y = a.y + ratio * dy;
      const distanceM = Math.hypot(t.x - x, t.y - y);
      if (!best || distanceM < best.distanceM) best = { point: fromXY({ x, y }, origin), distanceM, alongM, segment: index - 1 };
    }
    along += length;
  }
  return best;
}

const walkMinutes = (meters: number) => Math.max(1, Math.round((meters / 1000 / WALK_SPEED_KMH) * 60));

/**
 * The best way to use this route for a trip from `from` to `to`, or null when
 * the route doesn't pass close enough, goes the other way, or the ride is too short.
 */
export function planRideAlong(path: readonly GeoPoint[], from: GeoPoint, to: GeoPoint, maxWalkMeters = MAX_WALK_METERS): RideAlongPlan | null {
  if (path.length < 2) return null;
  const lengths = segmentLengths(path, path[0]);
  const pickup = project(path, lengths, from);
  if (!pickup) return null;
  const dropoff = project(path, lengths, to, pickup.alongM + MIN_RIDE_KM * 1000);
  if (!dropoff) return null;
  const walkIn = Math.round(pickup.distanceM * WALK_FACTOR);
  const walkOut = Math.round(dropoff.distanceM * WALK_FACTOR);
  if (walkIn > maxWalkMeters || walkOut > maxWalkMeters) return null;
  // Riding must spare a good part of the walk; a route that only grazes the trip is no help.
  const end = toXY(to, from);
  if (walkIn + walkOut > Math.hypot(end.x, end.y) * WALK_FACTOR * MAX_WALK_SHARE) return null;
  const rideKm = Math.round((dropoff.alongM - pickup.alongM) / 10) / 100;
  if (rideKm < MIN_RIDE_KM) return null;
  return {
    pickup: pickup.point,
    dropoff: dropoff.point,
    walkToPickupMeters: walkIn,
    walkToPickupMinutes: walkMinutes(walkIn),
    walkFromDropoffMeters: walkOut,
    walkFromDropoffMinutes: walkMinutes(walkOut),
    rideKm,
    rideMinutes: Math.max(1, Math.round((rideKm / DRIVE_SPEED_KMH) * 60)),
    pickupAlongKm: Math.round(pickup.alongM / 10) / 100,
    ridePath: [pickup.point, ...path.slice(pickup.segment + 1, dropoff.segment + 1), dropoff.point],
  };
}

export type RouteMatch = {
  driver: DriverSummary;
  plan: RideAlongPlan;
  fareMnt: number;
  /** Minutes from now until the car reaches the pickup point. */
  carAtPickupMinutes: number;
  /** Minutes the passenger can wait before setting off on foot (negative: too late). */
  leaveInMinutes: number;
  /** Minutes from now until the passenger reaches their destination. */
  arriveInMinutes: number;
};

/** The path a driver will follow; a route saved before paths existed is a straight line. */
export function driverPath(driver: DriverSummary): GeoPoint[] {
  if (driver.path && driver.path.length > 1) return [...driver.path];
  return driver.route ? [driver.route.origin, driver.route.destination] : [];
}

/**
 * Routes that pass close to the trip, best first: least walking and earliest
 * arrival. A car that reaches the pickup before the passenger could walk there
 * is left out.
 */
export function matchRoutes(drivers: readonly DriverSummary[], trip: { from: GeoPoint; to: GeoPoint }, maxWalkMeters = MAX_WALK_METERS): RouteMatch[] {
  return drivers
    .flatMap((driver): RouteMatch[] => {
      const plan = planRideAlong(driverPath(driver), trip.from, trip.to, maxWalkMeters);
      if (!plan) return [];
      const carAtPickupMinutes = driver.arrivalMinutes + Math.round((plan.pickupAlongKm / DRIVE_SPEED_KMH) * 60);
      const leaveInMinutes = carAtPickupMinutes - plan.walkToPickupMinutes;
      if (leaveInMinutes < -1) return [];
      const priced = { ...driver, sharedDistanceKm: plan.rideKm, additionalDetourKm: 0 };
      // The same quote the trip and payment screens show for this driver.
      const fareMnt = quoteTrip(priced).farePerPassenger;
      return [{
        driver: priced,
        plan,
        fareMnt,
        carAtPickupMinutes,
        leaveInMinutes: Math.max(0, leaveInMinutes),
        arriveInMinutes: carAtPickupMinutes + plan.rideMinutes + plan.walkFromDropoffMinutes,
      }];
    })
    .sort((a, b) => (a.plan.walkToPickupMinutes + a.plan.walkFromDropoffMinutes + a.arriveInMinutes) - (b.plan.walkToPickupMinutes + b.plan.walkFromDropoffMinutes + b.arriveInMinutes));
}

export type NoMatchReason =
  | { kind: 'too_far'; walkMeters: number }
  | { kind: 'wrong_way' }
  | { kind: 'too_short' }
  | { kind: 'too_late'; carAtPickupMinutes: number };

/** Why a route did not make the list, with the walk it would take; for the "nothing fits" screen. */
export function explainRoute(driver: DriverSummary, trip: { from: GeoPoint; to: GeoPoint }): { driver: DriverSummary; reason: NoMatchReason; walkMeters: number } | null {
  const path = driverPath(driver);
  if (path.length < 2) return null;
  const lengths = segmentLengths(path, path[0]);
  const pickup = project(path, lengths, trip.from);
  const nearestDrop = project(path, lengths, trip.to);
  if (!pickup || !nearestDrop) return null;
  const walkMeters = Math.round((pickup.distanceM + nearestDrop.distanceM) * WALK_FACTOR);
  // The route passes near both ends but reaches the destination first.
  if (nearestDrop.alongM < pickup.alongM && walkMeters < MAX_WALK_METERS * 2) return { driver, reason: { kind: 'wrong_way' }, walkMeters };
  if (Math.max(pickup.distanceM, nearestDrop.distanceM) * WALK_FACTOR > MAX_WALK_METERS) return { driver, reason: { kind: 'too_far', walkMeters }, walkMeters };
  const plan = planRideAlong(path, trip.from, trip.to, Number.POSITIVE_INFINITY);
  if (!plan) return { driver, reason: { kind: 'too_short' }, walkMeters };
  const carAtPickupMinutes = driver.arrivalMinutes + Math.round((plan.pickupAlongKm / DRIVE_SPEED_KMH) * 60);
  return { driver, reason: { kind: 'too_late', carAtPickupMinutes }, walkMeters: plan.walkToPickupMeters + plan.walkFromDropoffMeters };
}

/** The routes closest to the trip that did not fit, nearest first. */
export function nearMisses(drivers: readonly DriverSummary[], trip: { from: GeoPoint; to: GeoPoint }, limit = 3) {
  return drivers
    .flatMap((driver) => explainRoute(driver, trip) ?? [])
    .sort((a, b) => a.walkMeters - b.walkMeters)
    .slice(0, limit);
}
