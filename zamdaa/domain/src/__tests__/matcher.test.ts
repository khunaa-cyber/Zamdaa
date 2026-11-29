import { describe, expect, it } from 'vitest';
import { isRouteCompatible, rankCandidates } from '../engines/matcher';

const base = { id: 'a', approved: true, active: true, availableSeats: 2, additionalDetourKm: 0.5, departureDifferenceMinutes: 5, pickupInRouteOrder: true, dropoffAfterPickup: true, farePerPassenger: 3600 };
describe('route matcher', () => {
  it('accepts a compatible route', () => expect(isRouteCompatible(base)).toBe(true));
  it('rejects opposite or out-of-order routes', () => expect(isRouteCompatible({ ...base, pickupInRouteOrder: false })).toBe(false));
  it('rejects excessive detour', () => expect(isRouteCompatible({ ...base, additionalDetourKm: 2 })).toBe(false));
  it('ranks deterministic candidates by detour', () => expect(rankCandidates([{ ...base, id: 'b', additionalDetourKm: 1 }, base])[0].id).toBe('a'));
});
