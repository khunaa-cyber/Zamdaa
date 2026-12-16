import { describe, expect, it } from 'vitest';

import { requestTemplates } from '../fixtures';
import { groupByStop } from '../logic';

describe('groupByStop from the phone position', () => {
  it('measures each stop from the given position and sorts nearest first', () => {
    const atShangriLa = { latitude: 47.91308, longitude: 106.92108 };
    const groups = groupByStop(requestTemplates, atShangriLa);
    expect(groups[0].stop).toBe('Улсын их дэлгүүр');
    expect(groups.at(-1)?.stop).toBe('ДЦС-3');
    expect(groups[0].distanceKm).toBeGreaterThan(0.5);
    expect(groups[0].distanceKm).toBeLessThan(2);
  });

  it('keeps the fixture distance when no position is known', () => {
    const groups = groupByStop(requestTemplates);
    expect(groups.map((group) => group.distanceKm)).toEqual([1.2, 1.6, 2.6]);
  });
});
