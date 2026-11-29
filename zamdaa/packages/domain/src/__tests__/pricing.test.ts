import { describe, expect, it } from 'vitest';
import { calculatePassengerFare, calculateSegmentedFares, createFareAdjustment } from '../engines/pricing';

describe('pricing', () => {
  it('calculates and rounds one-passenger fare to 100 MNT', () => {
    const result = calculatePassengerFare({ passengerCount: 1, sharedDistanceKm: 10, additionalDetourKm: 0 });
    expect(result.farePerPassenger).toBe(5_500);
    expect(result.farePerPassenger % 100).toBe(0);
  });

  it('reduces each fare when passengers share the cost', () => {
    const result = calculatePassengerFare({ passengerCount: 3, sharedDistanceKm: 10, additionalDetourKm: 1 });
    expect(result.farePerPassenger).toBe(2_000);
    expect(result.driverRevenue).toBeLessThanOrEqual(result.vehicleCost);
  });

  it.each([
    { passengerCount: 0, sharedDistanceKm: 10, additionalDetourKm: 0 },
    { passengerCount: 1, sharedDistanceKm: -1, additionalDetourKm: 0 },
    { passengerCount: 1.5, sharedDistanceKm: 2, additionalDetourKm: 0 },
  ])('rejects invalid input %#', (input) => {
    expect(() => calculatePassengerFare(input)).toThrow();
  });

  it('applies waiting charges only when cost cap has room', () => {
    const result = calculatePassengerFare({ passengerCount: 1, sharedDistanceKm: 1, additionalDetourKm: 4, waitingMinutes: 5 });
    expect(result.waitingFee).toBe(1_000);
    expect(result.driverRevenue).toBeLessThanOrEqual(result.vehicleCost);
  });

  it('allocates different route segments without exceeding aggregate cost', () => {
    const result = calculateSegmentedFares({
      additionalDetourKm: 0.8,
      segments: [
        { distanceKm: 4, passengerIds: ['p1'] },
        { distanceKm: 6, passengerIds: ['p1', 'p2'] },
        { distanceKm: 2, passengerIds: ['p2'] },
      ],
    });
    expect(result.fareByPassenger.p1).toBeGreaterThan(result.fareByPassenger.p2);
    expect(result.driverRevenue).toBeLessThanOrEqual(result.vehicleCost);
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
