import { describe, expect, it } from 'vitest';

import { demoPlaces, estimateDemoRoute, haversineKm, searchDemoPlaces } from '../demo-places';

describe('demo places (no Google key)', () => {
  it('lists every place for an empty query and filters by name', () => {
    expect(searchDemoPlaces('')).toHaveLength(demoPlaces.length);
    expect(searchDemoPlaces('баянхошуу').map((place) => place.id)).toEqual(['demo-bayankhoshuu']);
    expect(searchDemoPlaces('гэр хороолол').length).toBeGreaterThanOrEqual(3);
  });

  it('estimates a plausible street route', () => {
    const from = demoPlaces.find((place) => place.id === 'demo-bayankhoshuu')!.location;
    const to = demoPlaces.find((place) => place.id === 'demo-square')!.location;
    const straight = haversineKm(from, to);
    const route = estimateDemoRoute(from, to);
    expect(straight).toBeGreaterThan(5);
    expect(route.distanceKm).toBeGreaterThan(straight);
    expect(route.durationMinutes).toBeGreaterThan(10);
    expect(route.coordinates).toEqual([from, to]);
  });

  it('never returns a zero-length route', () => {
    const point = demoPlaces[0].location;
    expect(estimateDemoRoute(point, point).distanceKm).toBe(0.5);
  });
});
