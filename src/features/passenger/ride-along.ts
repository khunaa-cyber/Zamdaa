import { quoteTrip } from '@/features/demo/selectors';
import { dijkstra, type Edge, pathTo } from '@/features/maps/graph';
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
  /** The car leaves its path to fetch or drop the passenger (only on routes that allow a detour). */
  pickupAtDoor?: boolean;
  /** Extra km the car drives for this passenger; 0 when they walk to the path. */
  detourKm?: number;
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

/**
 * How far along the path (0 at its start, 1 at its end) the point nearest to
 * `point` lies; null for a path with no length. Orders a driver's stops.
 */
export function positionAlongPath(path: readonly GeoPoint[], point: GeoPoint): number | null {
  if (path.length < 2) return null;
  const lengths = segmentLengths(path, path[0]);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const nearest = project(path, lengths, point);
  return nearest && total > 0 ? nearest.alongM / total : null;
}

/** Same as request_ride: closer than this to the path, the passenger walks to it. */
export const MEET_TOLERANCE_M = 120;
/** Same as request_ride: road distance ≈ 1.3 × straight line. */
const DETOUR_ROAD_FACTOR = 1.3;

/** Out-and-back km the car adds to reach points this far from its path (request_ride's rule). */
export function doorDetourKm(pickupOffM: number, dropoffOffM: number): number {
  const side = (pickupOffM > MEET_TOLERANCE_M ? pickupOffM : 0) + (dropoffOffM > MEET_TOLERANCE_M ? dropoffOffM : 0);
  return Math.round(((2 * side) / 1000) * DETOUR_ROAD_FACTOR * 100) / 100;
}

/**
 * On a route that allows a detour, the car fetches the passenger at their own
 * start and/or takes them to their destination when either is too far to walk
 * from the path. Null when the route goes the other way, needs no detour, or
 * the detour is over the driver's limit. The server repeats the same check
 * and also counts detours already promised to other riders.
 */
export function planDoorPickup(path: readonly GeoPoint[], from: GeoPoint, to: GeoPoint, maxDetourKm: number): RideAlongPlan | null {
  if (maxDetourKm <= 0 || path.length < 2) return null;
  const lengths = segmentLengths(path, path[0]);
  const board = project(path, lengths, from);
  const alight = project(path, lengths, to);
  if (!board || !alight || alight.alongM <= board.alongM) return null;
  const detourKm = doorDetourKm(board.distanceM, alight.distanceM);
  if (detourKm <= 0 || detourKm > maxDetourKm) return null;
  const fetched = board.distanceM > MEET_TOLERANCE_M;
  const delivered = alight.distanceM > MEET_TOLERANCE_M;
  const sideKm = (((fetched ? board.distanceM : 0) + (delivered ? alight.distanceM : 0)) / 1000) * DETOUR_ROAD_FACTOR;
  const rideKm = Math.round(((alight.alongM - board.alongM) / 1000 + sideKm) * 100) / 100;
  if (rideKm < MIN_RIDE_KM) return null;
  const walkIn = fetched ? 0 : Math.round(board.distanceM * WALK_FACTOR);
  const walkOut = delivered ? 0 : Math.round(alight.distanceM * WALK_FACTOR);
  const pickup = fetched ? from : board.point;
  const dropoff = delivered ? to : alight.point;
  return {
    pickup,
    dropoff,
    walkToPickupMeters: walkIn,
    walkToPickupMinutes: walkIn > 0 ? walkMinutes(walkIn) : 0,
    walkFromDropoffMeters: walkOut,
    walkFromDropoffMinutes: walkOut > 0 ? walkMinutes(walkOut) : 0,
    rideKm,
    rideMinutes: Math.max(1, Math.round((rideKm / DRIVE_SPEED_KMH) * 60)),
    pickupAlongKm: Math.round(board.alongM / 10) / 100,
    ridePath: [pickup, board.point, ...path.slice(board.segment + 1, alight.segment + 1), alight.point, dropoff],
    pickupAtDoor: true,
    detourKm,
  };
}

const walkMinutes = (meters: number) => Math.max(1, Math.round((meters / 1000 / WALK_SPEED_KMH) * 60));

/**
 * The best way to use this route for a trip from `from` to `to`, or null when
 * the route doesn't pass close enough, goes the other way, or the ride is too short.
 */
/** How the search weighs a minute: walking is felt about twice as much as riding. */
export const PLAN_WEIGHTS = { walk: 2, ride: 1, boarding: 2 } as const;
/** Route nodes are placed at least this often along the path. */
const NODE_SPACING_M = 40;

type RouteNode = { point: GeoPoint; xy: { x: number; y: number }; alongM: number; segment: number };

/** Points along the path every ≤ NODE_SPACING_M metres, plus the exact nearest points to the trip's ends. */
function routeNodes(path: readonly GeoPoint[], lengths: readonly number[], extra: readonly Projection[]): RouteNode[] {
  const origin = path[0];
  const nodes: RouteNode[] = [];
  let along = 0;
  for (let index = 0; index < path.length - 1; index += 1) {
    const length = lengths[index];
    const steps = Math.max(1, Math.ceil(length / NODE_SPACING_M));
    const a = toXY(path[index], origin);
    const b = toXY(path[index + 1], origin);
    for (let step = 0; step < steps; step += 1) {
      const ratio = step / steps;
      const xy = { x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio };
      nodes.push({ point: step === 0 ? path[index] : fromXY(xy, origin), xy, alongM: along + length * ratio, segment: index });
    }
    along += length;
  }
  const last = path[path.length - 1];
  nodes.push({ point: last, xy: toXY(last, origin), alongM: along, segment: path.length - 2 });
  for (const projection of extra) nodes.push({ point: projection.point, xy: toXY(projection.point, origin), alongM: projection.alongM, segment: projection.segment });
  return nodes.sort((p, q) => p.alongM - q.alongM);
}

/**
 * The best way to use this route for a trip from `from` to `to`, found as a
 * shortest path with Dijkstra's algorithm.
 *
 * Graph: node 0 is the passenger's start, nodes 1..n are points along the
 * driver's path in driving order, node n+1 is the destination. Edges:
 *   start → route point   walk (only within reach, and only where the passenger
 *                         can get there before the car does)
 *   route point → next    ride, forward only: the route never changes
 *   route point → end     walk
 * Walking minutes weigh twice riding minutes plus a small boarding cost, so
 * the search can walk a little further to ride longer and get off closer,
 * which the nearest-point rule could not.
 *
 * Null when the route doesn't pass close enough, goes the other way, the ride
 * is too short, or riding saves too little walking.
 */
export function planRideAlong(path: readonly GeoPoint[], from: GeoPoint, to: GeoPoint, maxWalkMeters = MAX_WALK_METERS, carStartMinutes?: number): RideAlongPlan | null {
  if (path.length < 2) return null;
  const lengths = segmentLengths(path, path[0]);
  const nearFrom = project(path, lengths, from);
  const nearTo = project(path, lengths, to);
  const nodes = routeNodes(path, lengths, [nearFrom, nearTo].filter((item): item is Projection => item !== null));
  const origin = path[0];
  const start = toXY(from, origin);
  const end = toXY(to, origin);
  const walkFrom = nodes.map((node) => Math.hypot(node.xy.x - start.x, node.xy.y - start.y) * WALK_FACTOR);
  const walkTo = nodes.map((node) => Math.hypot(node.xy.x - end.x, node.xy.y - end.y) * WALK_FACTOR);
  const minutesWalking = (meters: number) => (meters / 1000 / WALK_SPEED_KMH) * 60;
  const minutesDriving = (meters: number) => (meters / 1000 / DRIVE_SPEED_KMH) * 60;
  const n = nodes.length;
  const target = n + 1;

  function* edges(node: number): Generator<Edge> {
    if (node === 0) {
      for (let index = 0; index < n; index += 1) {
        if (walkFrom[index] > maxWalkMeters) continue;
        // The passenger has to be there when the car passes (a minute of slack).
        if (carStartMinutes !== undefined && minutesWalking(walkFrom[index]) > carStartMinutes + minutesDriving(nodes[index].alongM) + 1) continue;
        yield { to: index + 1, weight: PLAN_WEIGHTS.walk * minutesWalking(walkFrom[index]) + PLAN_WEIGHTS.boarding };
      }
      return;
    }
    if (node === target) return;
    const index = node - 1;
    if (index + 1 < n) yield { to: node + 1, weight: PLAN_WEIGHTS.ride * minutesDriving(nodes[index + 1].alongM - nodes[index].alongM) };
    if (walkTo[index] <= maxWalkMeters) yield { to: target, weight: PLAN_WEIGHTS.walk * minutesWalking(walkTo[index]) };
  }

  const route = pathTo(dijkstra(n + 2, edges, 0, target), target);
  if (route.length < 3) return null;
  const board = nodes[route[1] - 1];
  const alight = nodes[route[route.length - 2] - 1];
  const walkIn = Math.round(walkFrom[route[1] - 1]);
  const walkOut = Math.round(walkTo[route[route.length - 2] - 1]);
  const rideKm = Math.round((alight.alongM - board.alongM) / 10) / 100;
  if (rideKm < MIN_RIDE_KM) return null;
  // Riding must spare a good part of the walk; a route that only grazes the trip is no help.
  if (walkIn + walkOut > Math.hypot(end.x - start.x, end.y - start.y) * WALK_FACTOR * MAX_WALK_SHARE) return null;
  return {
    pickup: board.point,
    dropoff: alight.point,
    walkToPickupMeters: walkIn,
    walkToPickupMinutes: walkMinutes(walkIn),
    walkFromDropoffMeters: walkOut,
    walkFromDropoffMinutes: walkMinutes(walkOut),
    rideKm,
    rideMinutes: Math.max(1, Math.round((rideKm / DRIVE_SPEED_KMH) * 60)),
    pickupAlongKm: Math.round(board.alongM / 10) / 100,
    ridePath: route.slice(1, -1).map((node) => nodes[node - 1].point),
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
      const path = driverPath(driver);
      // Walking to the path first; a driver who allows a detour can fetch the passenger instead.
      const plan = planRideAlong(path, trip.from, trip.to, maxWalkMeters, driver.arrivalMinutes) ?? planDoorPickup(path, trip.from, trip.to, driver.maxDetourKm ?? 0);
      if (!plan) return [];
      const carAtPickupMinutes = driver.arrivalMinutes + Math.round((plan.pickupAlongKm / DRIVE_SPEED_KMH) * 60);
      const leaveInMinutes = carAtPickupMinutes - plan.walkToPickupMinutes;
      if (leaveInMinutes < -1) return [];
      const priced = { ...driver, sharedDistanceKm: plan.rideKm, additionalDetourKm: plan.detourKm ?? 0 };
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
