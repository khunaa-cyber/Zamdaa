import { describe, expect, it } from 'vitest';

import {
  alongPathLegCost,
  bestSequence,
  estimatedLegCost,
  feasibleOrders,
  isValidOrder,
  planStops,
  type LatLng,
  type Rider,
} from '../engines/stop-sequencer';

// A straight east–west street: 1 km ≈ 0.01341° of longitude at UB's latitude.
const KM = 0.01341;
const at = (km: number, northKm = 0): LatLng => ({ latitude: 47.9 + northKm * 0.009, longitude: 106.8 + km * KM });
const open = { seats: 3, maxDetourKm: 1.5 };

/** Driver-first: every stop sits on a 10 km path at the given distance from its start. */
function onPath(stops: Record<string, [number, number]>) {
  const along: Record<string, number> = { start: 0, end: 10 };
  for (const [id, [pickup, dropoff]] of Object.entries(stops)) {
    along[`${id}:pickup`] = pickup;
    along[`${id}:dropoff`] = dropoff;
  }
  return alongPathLegCost(along);
}

const ids = (riders: string[]): Rider[] => riders.map((id) => ({ id }));
const keys = (result: ReturnType<typeof bestSequence>) => (result.ok ? result.plan.stops.map((stop) => stop.key) : []);

describe('stop sequencer', () => {
  it('tries all 90 valid orders for three riders, fewer when seats are short', () => {
    expect(feasibleOrders(ids(['a', 'b', 'c']), 3)).toHaveLength(90);
    expect(feasibleOrders(ids(['a', 'b', 'c']), 1)).toHaveLength(6);
    expect(feasibleOrders(ids(['a', 'b']), 0)).toHaveLength(0);
  });

  it('one rider: pickup then dropoff, no detour on the path', () => {
    const result = bestSequence(ids(['a']), onPath({ a: [2, 6] }), open);
    expect(keys(result)).toEqual(['a:pickup', 'a:dropoff']);
    expect(result.ok && result.plan.detourKm).toBe(0);
    expect(result.ok && result.plan.totalKm).toBe(10);
  });

  it('two riders: serves them in path order even when they overlap', () => {
    const result = bestSequence(ids(['late', 'early']), onPath({ late: [5, 9], early: [1, 7] }), open);
    expect(keys(result)).toEqual(['early:pickup', 'late:pickup', 'early:dropoff', 'late:dropoff']);
  });

  it('three riders: finds the shortest of the 90 orders off the path', () => {
    const points = {
      start: at(0), end: at(10),
      a: at(2, 0.3), b: at(4, -0.2), c: at(6, 0.1),
    };
    const cost = estimatedLegCost({
      start: points.start, end: points.end,
      'a:pickup': at(2, 0.3), 'a:dropoff': at(8, 0.2),
      'b:pickup': at(4, -0.2), 'b:dropoff': at(5, -0.2),
      'c:pickup': at(6, 0.1), 'c:dropoff': at(9, 0),
    });
    const result = bestSequence(ids(['c', 'a', 'b']), cost, { seats: 3, maxDetourKm: 3 });
    expect(keys(result)).toEqual(['a:pickup', 'b:pickup', 'b:dropoff', 'c:pickup', 'a:dropoff', 'c:dropoff']);
    // Brute force: no other valid order is faster.
    const total = (order: { riderId: string; kind: 'pickup' | 'dropoff' }[]) => {
      let from = 'start';
      let minutes = 0;
      for (const stop of order) { const key = `${stop.riderId}:${stop.kind}`; minutes += cost(from, key).minutes; from = key; }
      return minutes + cost(from, 'end').minutes;
    };
    const fastest = Math.min(...feasibleOrders(ids(['a', 'b', 'c']), 3).map(total));
    expect(result.ok && result.plan.totalMinutes).toBeCloseTo(fastest, 1);
  });

  it('never seats more riders than there are free seats', () => {
    // With one seat the overlapping riders must ride one after the other: the car turns back for b.
    const cost = onPath({ a: [1, 4], b: [2, 6] });
    const result = bestSequence(ids(['a', 'b']), cost, { seats: 1, maxDetourKm: 20 });
    expect(keys(result)).toEqual(['a:pickup', 'a:dropoff', 'b:pickup', 'b:dropoff']);
    expect(result.ok && result.plan.detourKm).toBe(8);
    // Within the usual 1.5 km that turn-back is too far, so b can't be taken.
    expect(bestSequence(ids(['a', 'b']), cost, { seats: 1, maxDetourKm: 1.5 })).toEqual({ ok: false, reason: 'detour' });
    expect(bestSequence([{ id: 'family', seats: 4 }], onPath({ family: [1, 3] }), open)).toEqual({ ok: false, reason: 'no_seats' });
  });

  it('rejects an order with a dropoff before its pickup, or too many in the car', () => {
    const riders = ids(['a', 'b']);
    expect(isValidOrder([{ riderId: 'a', kind: 'pickup' }, { riderId: 'a', kind: 'dropoff' }, { riderId: 'b', kind: 'pickup' }, { riderId: 'b', kind: 'dropoff' }], riders, 1)).toBe(true);
    expect(isValidOrder([{ riderId: 'a', kind: 'dropoff' }, { riderId: 'a', kind: 'pickup' }, { riderId: 'b', kind: 'pickup' }, { riderId: 'b', kind: 'dropoff' }], riders, 3)).toBe(false);
    expect(isValidOrder([{ riderId: 'a', kind: 'pickup' }, { riderId: 'b', kind: 'pickup' }, { riderId: 'a', kind: 'dropoff' }, { riderId: 'b', kind: 'dropoff' }], riders, 1)).toBe(false);
    expect(isValidOrder([{ riderId: 'a', kind: 'pickup' }, { riderId: 'a', kind: 'dropoff' }], riders, 3)).toBe(false);
    // Every order the sequencer tries passes the same check.
    expect(feasibleOrders(riders, 1).every((order) => isValidOrder(order, riders, 1))).toBe(true);
  });

  it('turns away a rider whose stops add more than the allowed detour', () => {
    const cost = estimatedLegCost({
      start: at(0), end: at(10),
      'near:pickup': at(3, 0.1), 'near:dropoff': at(7, 0.1),
      'far:pickup': at(5, 2), 'far:dropoff': at(6, 2),
    });
    const plan = planStops(ids(['near', 'far']), cost, { seats: 3, maxDetourKm: 1 });
    expect(plan.accepted).toEqual(['near']);
    expect(plan.rejected).toEqual([{ riderId: 'far', reason: 'detour' }]);
    expect(plan.plan?.detourKm).toBeLessThanOrEqual(1);
  });

  it('keeps every ride within 1.5 × the direct drive + 5 minutes', () => {
    // Minutes between stops (km the same); pairs not listed are far apart.
    const table: Record<string, number> = {
      'start>a:pickup': 1, 'a:pickup>b:pickup': 1, 'b:pickup>a:dropoff': 10, 'a:dropoff>b:dropoff': 1, 'b:dropoff>end': 1,
      'a:pickup>a:dropoff': 10, 'a:dropoff>b:pickup': 2, 'b:pickup>b:dropoff': 2, 'start>end': 10,
    };
    const cost = (from: string, to: string) => {
      const minutes = table[`${from}>${to}`] ?? table[`${to}>${from}`] ?? 30;
      return { km: minutes, minutes };
    };
    // Fastest overall (14 min) would keep b on board 11 min for a 2-minute trip; the limit is 8.
    const loose = bestSequence(ids(['a', 'b']), cost, { seats: 3, maxDetourKm: 50, rideLimit: { factor: 100, extraMinutes: 0 } });
    expect(keys(loose)).toEqual(['a:pickup', 'b:pickup', 'a:dropoff', 'b:dropoff']);
    const limited = bestSequence(ids(['a', 'b']), cost, { seats: 3, maxDetourKm: 50 });
    expect(keys(limited)).toEqual(['a:pickup', 'a:dropoff', 'b:pickup', 'b:dropoff']);
    expect(limited.ok && limited.plan.totalMinutes).toBe(16);
    for (const rider of limited.ok ? limited.plan.riders : []) expect(rider.rideMinutes).toBeLessThanOrEqual(rider.limitMinutes);
    // A limit that no order can meet is reported as such.
    const impossible = bestSequence(ids(['a']), () => ({ km: 1, minutes: 10 }), { seats: 3, maxDetourKm: 20, rideLimit: { factor: 0.5, extraMinutes: 0 } });
    expect(impossible).toEqual({ ok: false, reason: 'ride_time' });
  });

  it('takes three riders at most', () => {
    const cost = onPath({ a: [1, 2], b: [3, 4], c: [5, 6], d: [7, 8] });
    expect(bestSequence(ids(['a', 'b', 'c', 'd']), cost, open)).toEqual({ ok: false, reason: 'too_many_riders' });
    expect(planStops(ids(['a', 'b', 'c', 'd']), cost, open).rejected).toEqual([{ riderId: 'd', reason: 'too_many_riders' }]);
  });
});
