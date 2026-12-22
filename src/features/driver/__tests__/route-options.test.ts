import { describe, expect, it } from 'vitest';

import type { RouteDetails } from '@/features/maps/types';
import { buildRouteOptions, pathKm } from '../route-options';

const a = { latitude: 47.9145, longitude: 106.885 };
const b = { latitude: 47.915, longitude: 106.9016 };
const c = { latitude: 47.9189, longitude: 106.9177 };
const google = (distanceMeters: number, coordinates = [a, b, c], extra: Partial<RouteDetails> = {}): RouteDetails => ({
  distanceMeters, distanceKm: distanceMeters / 1000, durationSeconds: 900, durationMinutes: 15, encodedPolyline: '', coordinates, ...extra,
});

describe('route options', () => {
  it("lists Google's ways with their road names and tags", () => {
    const options = buildRouteOptions(null, [
      google(2600, [a, b, c], { description: 'Энхтайваны өргөн чөлөө', labels: ['DEFAULT_ROUTE'] }),
      google(3100, [a, c], { labels: ['DEFAULT_ROUTE_ALTERNATE'] }),
    ]);
    expect(options.map((option) => [option.distanceKm, option.via, option.tag])).toEqual([[2.6, 'Энхтайваны өргөн чөлөө', 'Хамгийн хурдан'], [3.1, null, null]]);
  });

  it('puts the way saved last time first', () => {
    const options = buildRouteOptions([a, b, c], [google(2600)]);
    expect(options[0]).toMatchObject({ key: 'saved', tag: 'Хадгалсан' });
    expect(options[0].distanceKm).toBeCloseTo(pathKm([a, b, c]), 5);
    expect(options).toHaveLength(2);
  });

  it('drops a Google answer without a path', () => {
    expect(buildRouteOptions(null, [google(2600, [])])).toEqual([]);
  });
});
