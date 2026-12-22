import { bestSequence, MAX_RIDERS, stopKey, type LegCost, type StopKey } from '@domain/engines/stop-sequencer';

import type { TravelLeg } from '@/features/maps/google-maps-service';
import type { GeoPoint } from '@/features/maps/types';

type Rider = { id: string; pickupGeo: GeoPoint; dropoffGeo: GeoPoint };

/** The trip's points by stop key: the route's ends and every rider's pickup and drop-off. */
export function tripPoints(origin: GeoPoint, destination: GeoPoint, riders: readonly Rider[]): { keys: StopKey[]; points: Record<StopKey, GeoPoint> } {
  const points: Record<StopKey, GeoPoint> = { start: origin, end: destination };
  for (const rider of riders) {
    points[stopKey(rider.id, 'pickup')] = rider.pickupGeo;
    points[stopKey(rider.id, 'dropoff')] = rider.dropoffGeo;
  }
  return { keys: Object.keys(points), points };
}

/** Leg costs from a road matrix over `keys`; a pair the matrix lacks uses `fallback`. */
export function matrixLegCost(keys: readonly StopKey[], matrix: readonly (readonly (TravelLeg | null)[])[], fallback: LegCost): LegCost {
  const index = new Map(keys.map((key, position) => [key, position]));
  return (from, to) => {
    const leg = matrix[index.get(from) ?? -1]?.[index.get(to) ?? -1];
    return leg ?? fallback(from, to);
  };
}

/**
 * The order to serve the riders in (stop ids, which equal the sequencer's stop
 * keys) and the stop points in that order, or null when there is nothing to
 * plan. The server has already checked seats and detours, so the fastest valid
 * order is taken without a detour cap.
 */
export function orderTrip(riders: readonly Rider[], cost: LegCost, seats: number, onboard: readonly string[] = []): { stopIds: string[]; stops: GeoPoint[]; detourKm: number } | null {
  if (riders.length === 0 || riders.length > MAX_RIDERS) return null;
  const result = bestSequence(riders.map((rider) => ({ id: rider.id })), cost, { seats: Math.max(seats, riders.length), maxDetourKm: Number.POSITIVE_INFINITY, onboard });
  if (!result.ok) return null;
  const byId = new Map(riders.map((rider) => [rider.id, rider]));
  return {
    stopIds: result.plan.stops.map((stop) => stop.key),
    stops: result.plan.stops.map((stop) => {
      const rider = byId.get(stop.riderId) as Rider;
      return stop.kind === 'pickup' ? rider.pickupGeo : rider.dropoffGeo;
    }),
    detourKm: result.plan.detourKm,
  };
}

type PlanRequest = { id: string; status: string; routeId: string };
type PlanStop = { requestId: string; kind: 'pickup' | 'dropoff'; status: string };
const ahead = (stop: PlanStop) => stop.status === 'pending' || stop.status === 'arrived';

/**
 * Who the next plan has to serve. Before the trip: everyone accepted on the
 * route. During it: riders with a stop still ahead, those already picked up
 * (`onboard`) needing only their drop-off. `midTrip` means some stop has been
 * served, so the plan must start where the car is, not at the route's start.
 */
export function replanScope(state: { trip: { routeId: string; stops: readonly PlanStop[] } | null; requests: readonly PlanRequest[] }): { routeId: string; riderIds: string[]; onboard: string[]; midTrip: boolean } | null {
  if (state.trip) {
    const riderIds = [...new Set(state.trip.stops.filter(ahead).map((stop) => stop.requestId))];
    const onboard = riderIds.filter((id) => state.trip?.stops.some((stop) => stop.requestId === id && stop.kind === 'pickup' && !ahead(stop)));
    return { routeId: state.trip.routeId, riderIds, onboard, midTrip: state.trip.stops.some((stop) => !ahead(stop)) };
  }
  const accepted = state.requests.filter((request) => request.status === 'accepted');
  if (accepted.length === 0) return null;
  const routeId = accepted[0].routeId;
  return { routeId, riderIds: accepted.filter((request) => request.routeId === routeId).map((request) => request.id), onboard: [], midTrip: false };
}

/** The stop the car is at or served last: where it is when GPS gives no answer; null before the first stop. */
export function lastKnownStop<T extends PlanStop>(stops: readonly T[]): T | null {
  return stops.find((stop) => stop.status === 'arrived') ?? [...stops].reverse().find((stop) => stop.status === 'boarded' || stop.status === 'dropped' || stop.status === 'no_show') ?? null;
}

/**
 * Changes when a booking is accepted or cancelled (or a rider is a no-show),
 * not when a stop is served: serving stops in the planned order keeps it best.
 */
export function ridersSignature(state: { trip: { routeId: string; stops: readonly PlanStop[] } | null; requests: readonly PlanRequest[] }): string {
  if (state.trip) {
    const riding = state.trip.stops.filter((stop) => stop.status !== 'no_show' && stop.status !== 'skipped').map((stop) => stop.requestId);
    return `trip|${state.trip.routeId}|${[...new Set(riding)].sort().join(',')}`;
  }
  const scope = replanScope(state);
  return scope ? `before|${scope.routeId}|${[...scope.riderIds].sort().join(',')}` : '';
}
