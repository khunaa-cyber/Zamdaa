import { describe, expect, it } from 'vitest';

import { dijkstra, type Edge, pathTo } from '../graph';

describe('dijkstra', () => {
  // 0 → 1 (4), 0 → 2 (1), 2 → 1 (2), 1 → 3 (1), 2 → 3 (5)
  const graph: Record<number, Edge[]> = {
    0: [{ to: 1, weight: 4 }, { to: 2, weight: 1 }],
    1: [{ to: 3, weight: 1 }],
    2: [{ to: 1, weight: 2 }, { to: 3, weight: 5 }],
    3: [],
    4: [],
  };
  const paths = dijkstra(5, (node) => graph[node], 0);

  it('finds the cheapest path, not the one with fewest edges', () => {
    expect(paths.dist[3]).toBe(4);
    expect(pathTo(paths, 3)).toEqual([0, 2, 1, 3]);
  });

  it('marks unreachable nodes', () => {
    expect(paths.dist[4]).toBe(Number.POSITIVE_INFINITY);
    expect(pathTo(paths, 4)).toEqual([]);
  });

  it('refuses negative weights', () => {
    expect(() => dijkstra(2, () => [{ to: 1, weight: -1 }], 0)).toThrow();
  });
});
