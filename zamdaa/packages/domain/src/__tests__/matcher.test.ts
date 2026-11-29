import { describe, expect, it } from 'vitest';
import { isRouteCompatible, rankCandidates, type MatchCandidate } from '../engines/matcher';

const base: MatchCandidate = { id: 'a', approved: true, active: true, availableSeats: 2, additionalDetourKm: 0.5, departureDifferenceMinutes: 5, pickupInRouteOrder: true, dropoffAfterPickup: true, farePerPassenger: 3_600 };

describe('matcher', () => {
  it('accepts a compatible route', () => expect(isRouteCompatible(base)).toBe(true));
  it('rejects an opposite or incorrect route order', () => expect(isRouteCompatible({ ...base, dropoffAfterPickup: false })).toBe(false));
  it('rejects a route with no seats', () => expect(isRouteCompatible({ ...base, availableSeats: 0 })).toBe(false));
  it('rejects an unapproved driver', () => expect(isRouteCompatible({ ...base, approved: false })).toBe(false));
  it('rejects excessive or negative detours', () => {
    expect(isRouteCompatible({ ...base, additionalDetourKm: 2 })).toBe(false);
    expect(isRouteCompatible({ ...base, additionalDetourKm: -1 })).toBe(false);
  });
  it('rejects departure differences in either direction', () => {
    expect(isRouteCompatible({ ...base, departureDifferenceMinutes: 11 })).toBe(false);
    expect(isRouteCompatible({ ...base, departureDifferenceMinutes: -11 })).toBe(false);
  });
  it('rejects unsatisfied matching preferences', () => expect(isRouteCompatible({ ...base, preferencesSatisfied: false })).toBe(false));
  it('ranks matching candidates deterministically', () => expect(rankCandidates([{ ...base, id: 'b', additionalDetourKm: 1 }, base])[0].id).toBe('a'));
});
