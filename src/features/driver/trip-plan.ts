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
export function orderTrip(riders: readonly Rider[], cost: LegCost, seats: number): { stopIds: string[]; stops: GeoPoint[]; detourKm: number } | null {
  if (riders.length === 0 || riders.length > MAX_RIDERS) return null;
  const result = bestSequence(riders.map((rider) => ({ id: rider.id })), cost, { seats: Math.max(seats, riders.length), maxDetourKm: Number.POSITIVE_INFINITY });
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
