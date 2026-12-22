import { describe, expect, it } from 'vitest';
import { calculatePassengerFare, calculateSegmentedFares, createFareAdjustment, rideFare, waitingFee } from '../engines/pricing';

describe('pricing: 800₮ per km for every passenger', () => {
  it('charges 800₮ for each km ridden, in whole tögrögs, not rounded to 100₮', () => {
    expect(rideFare(10)).toBe(8_000);
    expect(rideFare(2.3)).toBe(1_840);
    expect(rideFare(1.51)).toBe(1_208);
    expect(rideFare(0)).toBe(0);
  });

  it('does not change with the number of riders or the detour', () => {
    const one = calculatePassengerFare({ passengerCount: 1, sharedDistanceKm: 10, additionalDetourKm: 0 });
    const three = calculatePassengerFare({ passengerCount: 3, sharedDistanceKm: 10, additionalDetourKm: 2 });
    expect(one.farePerPassenger).toBe(8_000);
    expect(three.farePerPassenger).toBe(8_000);
    // The driver gets 90% of every fare.
    expect(one.driverRevenue).toBe(7_200);
    expect(three.driverRevenue).toBe(21_600);
    expect(three.platformRevenue).toBe(2_400);
    // Car cost is still reported but no longer caps the fare.
    expect(three.vehicleCost).toBe(6_000);
    expect(three.passengerSavings).toBe(20_000 - 8_000);
  });

  it.each([
    { passengerCount: 0, sharedDistanceKm: 10, additionalDetourKm: 0 },
    { passengerCount: 1, sharedDistanceKm: -1, additionalDetourKm: 0 },
    { passengerCount: 1.5, sharedDistanceKm: 2, additionalDetourKm: 0 },
  ])('rejects invalid input %#', (input) => {
    expect(() => calculatePassengerFare(input)).toThrow();
  });

  it('charges 500₮ per full waiting minute after 3 free ones, without a cap', () => {
    expect(waitingFee(3)).toBe(0);
    expect(waitingFee(3.9)).toBe(0);
    expect(waitingFee(5)).toBe(1_000);
    expect(waitingFee(23)).toBe(10_000);
    const result = calculatePassengerFare({ passengerCount: 1, sharedDistanceKm: 1, additionalDetourKm: 4, waitingMinutes: 5 });
    expect(result.waitingFee).toBe(1_000);
    expect(result.farePerPassenger).toBe(800 + 1_000);
  });

  it('prices each rider by the segments they ride', () => {
    const result = calculateSegmentedFares({
      additionalDetourKm: 0.8,
      segments: [
        { distanceKm: 4, passengerIds: ['p1'] },
        { distanceKm: 6, passengerIds: ['p1', 'p2'] },
        { distanceKm: 2, passengerIds: ['p2'] },
      ],
    });
    expect(result.fareByPassenger).toEqual({ p1: 8_000, p2: 6_400 });
    expect(result.platformRevenue).toBe(1_440);
    expect(result.driverRevenue).toBe(12_960);
  });

  it('does not issue a real refund for an unpaid booking', () => {
    const adjustment = createFareAdjustment({ bookingId: 'b1', previousFareMnt: 4_000, currentFareMnt: 3_500, paymentStatus: 'UNPAID' });
    expect(adjustment.kind).toBe('REFUND');
    expect(adjustment.shouldIssueRefund).toBe(false);
  });

  it('prevents duplicate fare adjustments by idempotency key', () => {
    const first = createFareAdjustment({ bookingId: 'b1', previousFareMnt: 4_000, currentFareMnt: 3_500, paymentStatus: 'PAID' });
    const duplicate = createFareAdjustment({ bookingId: 'b1', previousFareMnt: 4_000, currentFareMnt: 3_500, paymentStatus: 'PAID', existingIdempotencyKeys: [first.idempotencyKey] });
    expect(first.shouldIssueRefund).toBe(true);
    expect(duplicate.kind).toBe('NONE');
  });
});
