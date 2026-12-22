import { describe, expect, it } from 'vitest';

import { departureTimeFor, lineDistanceKm, placeFromPoint, pointAlongPath, rideStepIndex } from '../selectors';
import { formatMnt } from '../../ui/format';
import { sharedLine } from '../fixtures';

describe('passenger selectors', () => {
  it('maps booking states onto the 5-step tracker', () => {
    expect(rideStepIndex('REQUESTED')).toBe(0);
    expect(rideStepIndex('ACCEPTED')).toBe(1);
    expect(rideStepIndex('DRIVER_ARRIVING')).toBe(2);
    expect(rideStepIndex('PIN_VERIFIED')).toBe(3);
    expect(rideStepIndex('COMPLETED')).toBe(4);
  });

  it('formats tugrik amounts with thousands separators', () => {
    expect(formatMnt(13000)).toBe('13,000₮');
    expect(formatMnt(3700)).toBe('3,700₮');
    expect(formatMnt(1_234_567.4)).toBe('1,234,567₮');
    expect(formatMnt(0)).toBe('0₮');
    expect(formatMnt(-1500)).toBe('−1,500₮');
  });

  it('computes departure times relative to now, across midnight', () => {
    const now = new Date(2026, 11, 9, 23, 40);
    expect(departureTimeFor('Одоо', now)).toBe('23:40');
    expect(departureTimeFor('+30 мин', now)).toBe('00:10');
    expect(departureTimeFor('+60 мин', now)).toBe('00:40');
  });

  it('interpolates along a path', () => {
    const path = [{ latitude: 47.9, longitude: 106.9 }, { latitude: 47.92, longitude: 106.9 }];
    expect(pointAlongPath(path, 0)).toEqual(path[0]);
    expect(pointAlongPath(path, 1)).toEqual(path[1]);
    expect(pointAlongPath(path, 0.5)?.latitude).toBeCloseTo(47.91, 5);
    expect(pointAlongPath([], 0.5)).toBeNull();
  });

  it('measures the shared line and labels tapped points', () => {
    expect(lineDistanceKm(sharedLine.stops)).toBeGreaterThan(2);
    expect(placeFromPoint({ latitude: 47.91244, longitude: 106.92341 }).name).toBe('47.9124, 106.9234');
  });
});
