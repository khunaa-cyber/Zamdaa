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

import { shortestPath } from './graph-search';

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
  /**
   * Riders already in the car when the plan starts (a re-plan mid-trip, with
   * 'start' at the car's position): only their drop-off is left to serve and
   * their ride-time limit no longer applies.
   */
  onboard?: readonly string[];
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

/**
 * The fastest valid order by trying every one of them. Kept as the reference
 * the graph search (`bestSequence`) is tested against; it ignores `onboard`.
 */
export function bestSequenceByEnumeration(riders: readonly Rider[], cost: LegCost, options: SequenceOptions): SequenceResult {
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

type SearchState = {
  at: StopKey;
  picked: number;
  dropped: number;
  load: number;
  km: number;
  minutes: number;
  /** Minutes at which each rider boarded; -Infinity for riders on board from the start. */
  boardedAt: readonly number[];
  /** The rider index chosen at each step: the order the enumeration would meet this path in. */
  rank: readonly number[];
  stops: readonly SequencedStop[];
  timings: readonly RiderTiming[];
};

function compareRank(a: readonly number[], b: readonly number[]): number {
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) if (a[index] !== b[index]) return a[index] - b[index];
  return a.length - b.length;
}

/**
 * The fastest valid order for these riders, or why there is none.
 *
 * Dijkstra over the states of the trip: where the car is, who has been picked
 * up and who dropped off. Edges are the legs `cost` gives (Google's matrix or
 * the estimate), weighted by minutes. Pickup-before-dropoff and the seats are
 * built into which edges exist; the ride-time limit prunes an edge, and the
 * detour cap prunes the last leg to 'end'. A label is kept unless another one
 * at the same state is no slower, no longer, and boarded everyone in the car
 * no earlier, so the first plan to reach 'end' is the fastest valid one, the
 * same answer `bestSequenceByEnumeration` finds by trying every order.
 * No A* heuristic: road times need not obey the triangle inequality, so no
 * cheap bound is safe to use.
 */
export function bestSequence(riders: readonly Rider[], cost: LegCost, options: SequenceOptions): SequenceResult {
  if (riders.length > MAX_RIDERS) return { ok: false, reason: 'too_many_riders' };
  if (riders.some((rider) => seatsOf(rider) > options.seats)) return { ok: false, reason: 'no_seats' };
  const onboard = new Set(options.onboard ?? []);
  const startLoad = riders.reduce((sum, rider) => sum + (onboard.has(rider.id) ? seatsOf(rider) : 0), 0);
  if (startLoad > options.seats) return { ok: false, reason: 'no_seats' };
  const within = searchSequence(riders, cost, options, onboard, options.maxDetourKm);
  if (within) return { ok: true, plan: within };
  if (Number.isFinite(options.maxDetourKm) && searchSequence(riders, cost, options, onboard, Number.POSITIVE_INFINITY)) return { ok: false, reason: 'detour' };
  return { ok: false, reason: 'ride_time' };
}

function searchSequence(riders: readonly Rider[], cost: LegCost, options: SequenceOptions, onboard: ReadonlySet<string>, maxDetourKm: number): StopSequence | null {
  const limit = options.rideLimit ?? RIDE_TIME_LIMIT;
  const legs = cachedLegCost(cost);
  const direct = legs('start', 'end');
  const everyone = (1 << riders.length) - 1;
  const onboardMask = riders.reduce((mask, rider, index) => (onboard.has(rider.id) ? mask | (1 << index) : mask), 0);
  const directRide = riders.map((rider) => (onboard.has(rider.id) ? 0 : legs(stopKey(rider.id, 'pickup'), stopKey(rider.id, 'dropoff')).minutes));
  const start: SearchState = {
    at: 'start',
    picked: onboardMask,
    dropped: 0,
    load: riders.reduce((sum, rider, index) => sum + (onboardMask & (1 << index) ? seatsOf(rider) : 0), 0),
    km: 0,
    minutes: 0,
    boardedAt: riders.map((_, index) => (onboardMask & (1 << index) ? Number.NEGATIVE_INFINITY : 0)),
    rank: [],
    stops: [],
    timings: [],
  };

  const result = shortestPath<SearchState>({
    start,
    key: (state) => `${state.at}|${state.picked}|${state.dropped}`,
    isGoal: (state) => state.at === 'end',
    neighbors: (state) => {
      if (state.at === 'end') return [];
      if (state.dropped === everyone) {
        const leg = legs(state.at, 'end');
        const km = state.km + leg.km;
        if (km - direct.km > maxDetourKm + 1e-9) return [];
        return [{ to: { ...state, at: 'end', km, minutes: state.minutes + leg.minutes }, cost: leg.minutes }];
      }
      const edges: { to: SearchState; cost: number }[] = [];
      riders.forEach((rider, index) => {
        const bit = 1 << index;
        if (state.dropped & bit) return;
        const kind: StopKind = state.picked & bit ? 'dropoff' : 'pickup';
        if (kind === 'pickup' && state.load + seatsOf(rider) > options.seats) return;
        const key = stopKey(rider.id, kind);
        const leg = legs(state.at, key);
        const km = state.km + leg.km;
        const minutes = state.minutes + leg.minutes;
        const stop: SequencedStop = { riderId: rider.id, kind, key, atKm: round(km), atMinutes: round(minutes, 1) };
        let timings = state.timings;
        if (kind === 'dropoff' && !(onboardMask & bit)) {
          const rideMinutes = minutes - state.boardedAt[index];
          const limitMinutes = directRide[index] * limit.factor + limit.extraMinutes;
          if (rideMinutes > limitMinutes + 1e-9) return;
          timings = [...timings, { riderId: rider.id, rideMinutes: round(rideMinutes, 1), directMinutes: round(directRide[index], 1), limitMinutes: round(limitMinutes, 1) }];
        }
        edges.push({
          cost: leg.minutes,
          to: {
            at: key,
            picked: state.picked | bit,
            dropped: kind === 'dropoff' ? state.dropped | bit : state.dropped,
            load: state.load + (kind === 'pickup' ? seatsOf(rider) : -seatsOf(rider)),
            km,
            minutes,
            boardedAt: kind === 'pickup' ? state.boardedAt.map((value, at) => (at === index ? minutes : value)) : state.boardedAt,
            rank: [...state.rank, index],
            stops: [...state.stops, stop],
            timings,
          },
        });
      });
      return edges;
    },
    dominates: (a, b) => {
      const x = a.state;
      const y = b.state;
      if (a.cost > b.cost + 1e-9 || x.km > y.km + 1e-9) return false;
      const inCar = x.picked & ~x.dropped;
      for (let index = 0; index < riders.length; index += 1) if (inCar & (1 << index) && x.boardedAt[index] < y.boardedAt[index] - 1e-9) return false;
      const strictly = a.cost < b.cost - 1e-9 || x.km < y.km - 1e-9 || riders.some((_, index) => inCar & (1 << index) && x.boardedAt[index] > y.boardedAt[index] + 1e-9);
      return strictly || compareRank(x.rank, y.rank) <= 0;
    },
    tieBreak: (a, b) => compareRank(a.rank, b.rank),
  });
  if (!result.found) return null;
  const end = result.path[result.path.length - 1];
  return {
    stops: [...end.stops],
    totalKm: round(end.km),
    totalMinutes: round(end.minutes, 1),
    directKm: round(direct.km),
    directMinutes: round(direct.minutes, 1),
    detourKm: round(Math.max(0, end.km - direct.km)),
    riders: [...end.timings],
  };
}

/** Asks `cost` once per pair of stops; later asks reuse the answer (one cache per plan). */
export function cachedLegCost(cost: LegCost): LegCost {
  const seen = new Map<string, Leg>();
  return (from, to) => {
    const key = `${from}>${to}`;
    let leg = seen.get(key);
    if (!leg) {
      leg = cost(from, to);
      seen.set(key, leg);
    }
    return leg;
  };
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
