import { describe, expect, it } from 'vitest';
import { calculatePassengerFare } from '../engines/pricing';

describe('pricing engine', () => {
  it('calculates a fare for one passenger', () => {
    expect(calculatePassengerFare({ passengerCount: 1, sharedDistanceKm: 10, additionalDetourKm: 0 }).farePerPassenger).toBe(5500);
  });
  it('calculates a reduced fare for multiple passengers', () => {
    expect(calculatePassengerFare({ passengerCount: 3, sharedDistanceKm: 10, additionalDetourKm: 1 }).farePerPassenger).toBe(2000);
  });
  it('rejects invalid passenger counts', () => {
    expect(() => calculatePassengerFare({ passengerCount: 0, sharedDistanceKm: 10, additionalDetourKm: 0 })).toThrow();
  });
  it('rounds fares to 100 MNT', () => {
    expect(calculatePassengerFare({ passengerCount: 2, sharedDistanceKm: 3.25, additionalDetourKm: 0 }).farePerPassenger % 100).toBe(0);
  });
  it('applies the waiting fee within the cost-sharing guard', () => {
    expect(calculatePassengerFare({ passengerCount: 2, sharedDistanceKm: 10, additionalDetourKm: 0, waitingMinutes: 5 }).waitingFee).toBe(500);
  });
});
