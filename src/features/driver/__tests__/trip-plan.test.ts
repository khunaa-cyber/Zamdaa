import { estimatedLegCost } from '@domain/engines/stop-sequencer';
import { describe, expect, it } from 'vitest';

import { matrixLegCost, orderTrip, tripPoints } from '../trip-plan';

const at = (km: number, northKm = 0) => ({ latitude: 47.9 + northKm * 0.009, longitude: 106.8 + km * 0.01341 });
const rider = (id: string, pickup: [number, number], dropoff: [number, number]) => ({ id, pickupGeo: at(...pickup), dropoffGeo: at(...dropoff) });

describe('trip plan', () => {
  const riders = [rider('far', [6, 0.5], [9, 0]), rider('near', [2, 0.2], [7, 0.1])];
  const { keys, points } = tripPoints(at(0), at(10), riders);

  it('keys every stop like the store does (`<booking id>:pickup`)', () => {
    expect(keys).toEqual(['start', 'end', 'far:pickup', 'far:dropoff', 'near:pickup', 'near:dropoff']);
  });

  it('orders the stops by the fastest valid sequence', () => {
    const plan = orderTrip(riders, estimatedLegCost(points), 3);
    expect(plan?.stopIds).toEqual(['near:pickup', 'far:pickup', 'near:dropoff', 'far:dropoff']);
    expect(plan?.stops[0]).toEqual(points['near:pickup']);
  });

  it('takes road times from the matrix and the estimate for pairs it lacks', () => {
    const estimate = estimatedLegCost(points);
    const matrix = keys.map((from) => keys.map((to) => (from === 'start' && to === 'far:pickup' ? { km: 1, minutes: 1 } : null)));
    const cost = matrixLegCost(keys, matrix, estimate);
    expect(cost('start', 'far:pickup')).toEqual({ km: 1, minutes: 1 });
    expect(cost('start', 'near:pickup')).toEqual(estimate('start', 'near:pickup'));
    // A faster order that would keep a rider on board past 1.5 × their trip + 5 min is not taken.
    const shortcut = keys.map((from) => keys.map((to) => (from === 'start' && to === 'far:pickup') || (from === 'far:pickup' && to === 'near:pickup') ? { km: 1, minutes: 1 } : null));
    expect(orderTrip(riders, matrixLegCost(keys, shortcut, estimate), 3)?.stopIds[0]).toBe('near:pickup');
  });

  it('has nothing to plan without riders or past three', () => {
    expect(orderTrip([], estimatedLegCost(points), 3)).toBeNull();
    const four = [...riders, rider('c', [1, 0], [2, 0]), rider('d', [3, 0], [4, 0])];
    expect(orderTrip(four, estimatedLegCost(tripPoints(at(0), at(10), four).points), 4)).toBeNull();
  });
});
