/**
 * Multi-stop order for one car: the driver picks up and drops off up to three
 * riders (six stops) between the route's start and end.
 *
 * Every order in which each rider is picked up before being dropped off is
 * tried (at most 6! / 2³ = 90 for three riders) and the one with the shortest
 * total drive time wins, provided that
 *   - the riders in the car never exceed the free seats,
 *   - the extra distance over driving start → end directly stays within
 *     `maxDetourKm`,
 *   - no rider sits in the car longer than RIDE_TIME_LIMIT allows.
 *
 * Pure: travel times come from a `LegCost` the caller builds (Google, a
 * distance along the driver's path, or `estimatedLegCost` offline).
 */

export type LatLng = { latitude: number; longitude: number };
export type Leg = { km: number; minutes: number };
export type StopKind = 'pickup' | 'dropoff';
/** 'start', 'end', or `${riderId}:pickup` / `${riderId}:dropoff`. */
export type StopKey = string;
export type LegCost = (from: StopKey, to: StopKey) => Leg;

export type Rider = { id: string; seats?: number };
export type SequenceOptions = {
  /** Free seats in the car when it starts. */
  seats: number;
  maxDetourKm: number;
  /** A rider's time in the car may be at most `factor` × the direct drive + `extraMinutes`. */
  rideLimit?: { factor: number; extraMinutes: number };
};

export const MAX_RIDERS = 3;
export const RIDE_TIME_LIMIT = { factor: 1.5, extraMinutes: 5 } as const;
/** Offline estimate: road distance ≈ 1.3 × straight line, at the average UB speed. */
export const ESTIMATE = { roadFactor: 1.3, speedKmh: 22 } as const;

export type SequencedStop = { riderId: string; kind: StopKind; key: StopKey; atKm: number; atMinutes: number };
export type RiderTiming = { riderId: string; rideMinutes: number; directMinutes: number; limitMinutes: number };
export type StopSequence = {
  stops: SequencedStop[];
  totalKm: number;
  totalMinutes: number;
  directKm: number;
  directMinutes: number;
  detourKm: number;
  riders: RiderTiming[];
};
export type Infeasible = 'too_many_riders' | 'no_seats' | 'ride_time' | 'detour';
export type SequenceResult = { ok: true; plan: StopSequence } | { ok: false; reason: Infeasible };

export const stopKey = (riderId: string, kind: StopKind): StopKey => `${riderId}:${kind}`;
const seatsOf = (rider: Rider) => rider.seats ?? 1;
const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

/**
 * Whether `order` is a valid way to serve these riders: each rider appears
 * once as pickup and once as dropoff, pickup first, and the car never holds
 * more than `seats` riders.
 */
export function isValidOrder(order: readonly { riderId: string; kind: StopKind }[], riders: readonly Rider[], seats: number): boolean {
  const seatMap = new Map(riders.map((rider) => [rider.id, seatsOf(rider)]));
  const state = new Map<string, StopKind>();
  let load = 0;
  for (const stop of order) {
    const need = seatMap.get(stop.riderId);
    if (need === undefined) return false;
    const before = state.get(stop.riderId);
    if (stop.kind === 'pickup') {
      if (before !== undefined) return false;
      load += need;
      if (load > seats) return false;
    } else {
      if (before !== 'pickup') return false;
      load -= need;
    }
    state.set(stop.riderId, stop.kind);
  }
  return state.size === riders.length && [...state.values()].every((kind) => kind === 'dropoff');
}

/** Every order that respects pickup-before-dropoff and the seats; 90 at most for three riders. */
export function feasibleOrders(riders: readonly Rider[], seats: number): { riderId: string; kind: StopKind }[][] {
  const orders: { riderId: string; kind: StopKind }[][] = [];
  const picked = new Set<string>();
  const dropped = new Set<string>();
  const current: { riderId: string; kind: StopKind }[] = [];
  function walk(load: number): void {
    if (current.length === riders.length * 2) {
      orders.push([...current]);
      return;
    }
    for (const rider of riders) {
      if (!picked.has(rider.id)) {
        if (load + seatsOf(rider) > seats) continue;
        picked.add(rider.id);
        current.push({ riderId: rider.id, kind: 'pickup' });
        walk(load + seatsOf(rider));
        current.pop();
        picked.delete(rider.id);
      } else if (!dropped.has(rider.id)) {
        dropped.add(rider.id);
        current.push({ riderId: rider.id, kind: 'dropoff' });
        walk(load - seatsOf(rider));
        current.pop();
        dropped.delete(rider.id);
      }
    }
  }
  walk(0);
  return orders;
}

/** The fastest valid order for these riders, or why there is none. */
export function bestSequence(riders: readonly Rider[], cost: LegCost, options: SequenceOptions): SequenceResult {
  if (riders.length > MAX_RIDERS) return { ok: false, reason: 'too_many_riders' };
  const limit = options.rideLimit ?? RIDE_TIME_LIMIT;
  const direct = cost('start', 'end');
  const orders = feasibleOrders(riders, options.seats);
  if (orders.length === 0) return { ok: false, reason: 'no_seats' };

  const directRide = new Map(riders.map((rider) => [rider.id, cost(stopKey(rider.id, 'pickup'), stopKey(rider.id, 'dropoff')).minutes]));
  let best: StopSequence | null = null;
  let withinRideTime = false;
  for (const order of orders) {
    let at: StopKey = 'start';
    let km = 0;
    let minutes = 0;
    const stops: SequencedStop[] = [];
    const boardedAt = new Map<string, number>();
    const timings: RiderTiming[] = [];
    let ridesOk = true;
    for (const stop of order) {
      const key = stopKey(stop.riderId, stop.kind);
      const leg = cost(at, key);
      km += leg.km;
      minutes += leg.minutes;
      at = key;
      stops.push({ ...stop, key, atKm: round(km), atMinutes: round(minutes, 1) });
      if (stop.kind === 'pickup') {
        boardedAt.set(stop.riderId, minutes);
      } else {
        const directMinutes = directRide.get(stop.riderId) ?? 0;
        const rideMinutes = minutes - (boardedAt.get(stop.riderId) ?? minutes);
        const limitMinutes = directMinutes * limit.factor + limit.extraMinutes;
        timings.push({ riderId: stop.riderId, rideMinutes: round(rideMinutes, 1), directMinutes: round(directMinutes, 1), limitMinutes: round(limitMinutes, 1) });
        if (rideMinutes > limitMinutes + 1e-9) ridesOk = false;
      }
    }
    if (!ridesOk) continue;
    withinRideTime = true;
    const last = cost(at, 'end');
    km += last.km;
    minutes += last.minutes;
    const detourKm = Math.max(0, km - direct.km);
    if (detourKm > options.maxDetourKm + 1e-9) continue;
    if (!best || minutes < best.totalMinutes - 1e-9) {
      best = {
        stops,
        totalKm: round(km),
        totalMinutes: round(minutes, 1),
        directKm: round(direct.km),
        directMinutes: round(direct.minutes, 1),
        detourKm: round(detourKm),
        riders: timings,
      };
    }
  }
  if (best) return { ok: true, plan: best };
  return { ok: false, reason: withinRideTime ? 'detour' : 'ride_time' };
}

export type StopPlan = {
  /** The fastest order for the riders kept; null when nobody could be taken. */
  plan: StopSequence | null;
  accepted: string[];
  rejected: { riderId: string; reason: Infeasible }[];
};

/**
 * Adds riders one at a time in the order given (first come, first served) and
 * turns away any rider who cannot fit without breaking a limit for everyone.
 */
export function planStops(riders: readonly Rider[], cost: LegCost, options: SequenceOptions): StopPlan {
  const kept: Rider[] = [];
  const rejected: StopPlan['rejected'] = [];
  let plan: StopSequence | null = null;
  for (const rider of riders) {
    if (kept.length >= MAX_RIDERS) {
      rejected.push({ riderId: rider.id, reason: 'too_many_riders' });
      continue;
    }
    const result = bestSequence([...kept, rider], cost, options);
    if (result.ok) {
      kept.push(rider);
      plan = result.plan;
    } else {
      rejected.push({ riderId: rider.id, reason: result.reason });
    }
  }
  return { plan, accepted: kept.map((rider) => rider.id), rejected };
}

function haversineKm(a: LatLng, b: LatLng): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Leg costs without a routing service: straight line × 1.3 at 22 km/h. */
export function estimatedLegCost(points: Readonly<Record<StopKey, LatLng>>): LegCost {
  return (from, to) => {
    const a = points[from];
    const b = points[to];
    if (!a || !b) throw new Error(`Unknown stop ${!a ? from : to}`);
    const km = haversineKm(a, b) * ESTIMATE.roadFactor;
    return { km, minutes: (km / ESTIMATE.speedKmh) * 60 };
  };
}

/**
 * Leg costs for driver-first rides, where every stop lies on the driver's
 * path: the distance between two stops is the stretch of path between them.
 * Going back along the path means turning round and coming back, so it costs
 * the stretch twice over and the optimiser never prefers it.
 */
export function alongPathLegCost(alongKm: Readonly<Record<StopKey, number>>, speedKmh: number = ESTIMATE.speedKmh): LegCost {
  return (from, to) => {
    const a = alongKm[from];
    const b = alongKm[to];
    if (a === undefined || b === undefined) throw new Error(`Unknown stop ${a === undefined ? from : to}`);
    const km = b >= a ? b - a : 3 * (a - b);
    return { km, minutes: (km / speedKmh) * 60 };
  };
}
