import { describe, expect, it } from 'vitest';

import { decodePostgisPoint, distanceBetweenPointsKm } from '../postgis';

describe('PostGIS point decoding', () => {
  it('decodes the EWKB point returned by Supabase', () => {
    const point = decodePostgisPoint('0101000020E610000012A5BDC117BA5A4021B0726891F54740');

    expect(point?.longitude).toBeCloseTo(106.9077, 4);
    expect(point?.latitude).toBeCloseTo(47.9185, 4);
  });

  it('rejects malformed values', () => {
    expect(decodePostgisPoint('not-hex')).toBeNull();
    expect(decodePostgisPoint('')).toBeNull();
  });

  it('calculates a finite distance between route points', () => {
    const origin = { latitude: 47.9185, longitude: 106.9077 };
    const destination = { latitude: 47.9148, longitude: 106.9350 };

    expect(distanceBetweenPointsKm(origin, destination)).toBeGreaterThan(2);
    expect(distanceBetweenPointsKm(origin, destination)).toBeLessThan(3);
  });
});
