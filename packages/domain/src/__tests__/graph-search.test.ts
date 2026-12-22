import { describe, expect, it } from 'vitest';

import { shortestPath, shortestRoute } from '../engines/graph-search';
import { bestSequence, bestSequenceByEnumeration, cachedLegCost, isValidOrder, stopKey, type Leg, type LegCost, type Rider, type StopKey } from '../engines/stop-sequencer';

describe('graph search (Dijkstra / A*)', () => {
  const graph = {
    a: [{ to: 'b', cost: 4 }, { to: 'c', cost: 1 }],
    c: [{ to: 'b', cost: 2 }, { to: 'd', cost: 7 }],
    b: [{ to: 'd', cost: 1 }],
  };

  it('finds the cheapest path, not the one with fewest edges', () => {
    expect(shortestRoute(graph, 'a', 'd')).toEqual({ found: true, nodes: ['a', 'c', 'b', 'd'], cost: 4 });
  });

  it('reports an unreachable goal', () => {
    expect(shortestRoute(graph, 'd', 'a')).toEqual({ found: false });
  });

  it('an admissible heuristic (A*) gives the same answer with fewer expansions', () => {
    // A 30 × 30 grid, unit steps, from one corner to the other.
    const size = 30;
    const parse = (node: string) => node.split(',').map(Number) as [number, number];
    const problem = {
      start: '0,0',
      key: (node: string) => node,
      isGoal: (node: string) => node === `${size - 1},${size - 1}`,
      neighbors: (node: string) => {
        const [x, y] = parse(node);
        return [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < size && ny < size).map(([nx, ny]) => ({ to: `${nx},${ny}`, cost: 1 }));
      },
    };
    const dijkstra = shortestPath(problem);
    const astar = shortestPath({ ...problem, heuristic: (node: string) => { const [x, y] = parse(node); return size - 1 - x + (size - 1 - y); } });
    expect(dijkstra.found && dijkstra.cost).toBe(58);
    expect(astar.found && astar.cost).toBe(58);
    expect(astar.expanded).toBeLessThan(dijkstra.expanded);
  });

  it('refuses negative edges', () => {
    expect(() => shortestRoute({ a: [{ to: 'b', cost: -1 }] }, 'a', 'b')).toThrow();
  });
});

/** A deterministic pseudo-random sequence, so a failure can be replayed. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

/** Asymmetric road-like costs: points in a 12 km square, with a random slowdown per leg. */
function randomCosts(next: () => number, riders: readonly Rider[]): LegCost {
  const point = new Map<StopKey, [number, number]>();
  const keys: StopKey[] = ['start', 'end', ...riders.flatMap((rider) => [stopKey(rider.id, 'pickup'), stopKey(rider.id, 'dropoff')])];
  for (const key of keys) point.set(key, [next() * 12, next() * 12]);
  const legs = new Map<string, Leg>();
  for (const from of keys) {
    for (const to of keys) {
      const [ax, ay] = point.get(from) as [number, number];
      const [bx, by] = point.get(to) as [number, number];
      const km = Math.hypot(ax - bx, ay - by) * (1.1 + next() * 0.5);
      legs.set(`${from}>${to}`, { km, minutes: (km / 22) * 60 * (1 + next() * 0.6) });
    }
  }
  return (from, to) => legs.get(`${from}>${to}`) as Leg;
}

describe('stop sequencer on Dijkstra', () => {
  it('matches trying every order on 400 random trips, including the reason when nothing fits', () => {
    const next = random(20261223);
    for (let trial = 0; trial < 400; trial += 1) {
      const count = 1 + Math.floor(next() * 3);
      const riders: Rider[] = Array.from({ length: count }, (_, index) => ({ id: `r${index}`, seats: next() < 0.2 ? 2 : 1 }));
      const cost = randomCosts(next, riders);
      const options = { seats: 1 + Math.floor(next() * 4), maxDetourKm: next() * 15, rideLimit: { factor: 1 + next(), extraMinutes: next() * 10 } };
      const search = bestSequence(riders, cost, options);
      const enumeration = bestSequenceByEnumeration(riders, cost, options);
      expect(search.ok).toBe(enumeration.ok);
      if (search.ok && enumeration.ok) {
        expect(search.plan.totalMinutes).toBeCloseTo(enumeration.plan.totalMinutes, 6);
        expect(search.plan.stops.map((stop) => stop.key)).toEqual(enumeration.plan.stops.map((stop) => stop.key));
        expect(isValidOrder(search.plan.stops, riders, options.seats)).toBe(true);
        expect(search.plan.detourKm).toBeLessThanOrEqual(options.maxDetourKm + 1e-9);
      } else if (!search.ok && !enumeration.ok) {
        expect(search.reason).toBe(enumeration.reason);
      }
    }
  });

  it('re-plans mid-trip: a rider already on board only needs dropping off', () => {
    // On a line: the car is at 0, `in` is on board and leaves at 6; `new` boards at 2 and leaves at 4; the route ends at 10.
    const along: Record<StopKey, number> = { start: 0, end: 10, 'in:dropoff': 6, 'new:pickup': 2, 'new:dropoff': 4 };
    const cost: LegCost = (from, to) => {
      const km = Math.abs(along[to] - along[from]);
      return { km, minutes: (km / 22) * 60 };
    };
    const result = bestSequence([{ id: 'in' }, { id: 'new' }], cost, { seats: 2, maxDetourKm: 0, onboard: ['in'] });
    expect(result.ok && result.plan.stops.map((stop) => stop.key)).toEqual(['new:pickup', 'new:dropoff', 'in:dropoff']);
    expect(result.ok && result.plan.riders.map((rider) => rider.riderId)).toEqual(['new']);
    // The rider on board takes a seat: with one seat the car must drop them off first and come back.
    const oneSeat = bestSequence([{ id: 'in' }, { id: 'new' }], cost, { seats: 1, maxDetourKm: Number.POSITIVE_INFINITY, onboard: ['in'] });
    expect(oneSeat.ok && oneSeat.plan.stops.map((stop) => stop.key)).toEqual(['in:dropoff', 'new:pickup', 'new:dropoff']);
    expect(bestSequence([{ id: 'in' }, { id: 'new' }], cost, { seats: 1, maxDetourKm: 0, onboard: ['in'] })).toEqual({ ok: false, reason: 'detour' });
  });

  it('asks the leg source once per pair of stops', () => {
    let calls = 0;
    const cost = cachedLegCost(() => {
      calls += 1;
      return { km: 1, minutes: 2 };
    });
    cost('start', 'a:pickup');
    cost('start', 'a:pickup');
    cost('a:pickup', 'start');
    expect(calls).toBe(2);
  });
});
