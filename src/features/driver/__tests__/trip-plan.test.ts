import { estimatedLegCost } from '@domain/engines/stop-sequencer';
import { describe, expect, it } from 'vitest';

import { matrixLegCost, orderTrip, replanScope, ridersSignature, tripPoints } from '../trip-plan';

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

  it('mid-trip, plans only the drop-off of a rider already on board', () => {
    const plan = orderTrip(riders, estimatedLegCost(points), 3, ['near']);
    expect(plan?.stopIds).toEqual(['far:pickup', 'near:dropoff', 'far:dropoff']);
  });
});

describe('when to plan again', () => {
  const requests = [
    { id: 'a', status: 'accepted', routeId: 'r' },
    { id: 'b', status: 'pending', routeId: 'r' },
  ];
  const stop = (requestId: string, kind: 'pickup' | 'dropoff', status: string) => ({ requestId, kind, status });

  it('before the trip: everyone accepted, from the route start', () => {
    expect(replanScope({ trip: null, requests })).toEqual({ routeId: 'r', riderIds: ['a'], onboard: [], midTrip: false });
    expect(replanScope({ trip: null, requests: [requests[1]] })).toBeNull();
  });

  it('during the trip: riders with a stop ahead, the boarded ones on board, from where the car is', () => {
    const trip = { routeId: 'r', stops: [stop('a', 'pickup', 'boarded'), stop('b', 'pickup', 'pending'), stop('a', 'dropoff', 'pending'), stop('b', 'dropoff', 'pending')] };
    expect(replanScope({ trip, requests })).toEqual({ routeId: 'r', riderIds: ['b', 'a'], onboard: ['a'], midTrip: true });
  });

  it('a new acceptance or a no-show changes the plan; serving a stop does not', () => {
    const before = ridersSignature({ trip: null, requests });
    expect(ridersSignature({ trip: null, requests: requests.map((request) => ({ ...request, status: 'accepted' })) })).not.toBe(before);
    const start = { routeId: 'r', stops: [stop('a', 'pickup', 'pending'), stop('a', 'dropoff', 'pending'), stop('b', 'pickup', 'pending'), stop('b', 'dropoff', 'pending')] };
    const signature = ridersSignature({ trip: start, requests });
    const boarded = { ...start, stops: start.stops.map((item, index) => (index === 0 ? { ...item, status: 'boarded' } : item)) };
    expect(ridersSignature({ trip: boarded, requests })).toBe(signature);
    const noShow = { ...start, stops: start.stops.map((item) => (item.requestId === 'b' ? { ...item, status: item.kind === 'pickup' ? 'no_show' : 'skipped' } : item)) };
    expect(ridersSignature({ trip: noShow, requests })).not.toBe(signature);
  });
});
