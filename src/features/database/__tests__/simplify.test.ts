import { describe, expect, it } from 'vitest';

import { simplifyPath, toLineEwkt } from '../postgis';

const at = (east: number, north: number) => ({ latitude: 47.91 + north / 111_320, longitude: 106.9 + east / 74_620 });

describe('Douglas–Peucker path simplification', () => {
  it('collapses a straight road to its ends', () => {
    const straight = Array.from({ length: 50 }, (_, index) => at(index * 20, 0));
    expect(simplifyPath(straight, 3)).toHaveLength(2);
  });

  it('keeps every bend', () => {
    // East 1 km, then north 1 km, then east again, with many points on each leg.
    const leg = (from: [number, number], to: [number, number]) => Array.from({ length: 20 }, (_, i) => at(from[0] + ((to[0] - from[0]) * i) / 20, from[1] + ((to[1] - from[1]) * i) / 20));
    const road = [...leg([0, 0], [1000, 0]), ...leg([1000, 0], [1000, 1000]), ...leg([1000, 1000], [2000, 1000]), at(2000, 1000)];
    const simple = simplifyPath(road, 3);
    expect(simple).toEqual([at(0, 0), at(1000, 0), at(1000, 1000), at(2000, 1000)]);
  });

  it('stays within the limit on a long winding path', () => {
    const winding = Array.from({ length: 5000 }, (_, index) => at(index * 3, Math.sin(index / 20) * 40));
    const ewkt = toLineEwkt(winding, 400) ?? '';
    const points = ewkt.split(',').length;
    expect(points).toBeLessThanOrEqual(400);
    expect(points).toBeGreaterThan(50);
  });
});
