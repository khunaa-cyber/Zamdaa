/**
 * Fares (decided 2026-12-22): every passenger pays 800₮ for each km they ride,
 * whoever else is in the car, not rounded beyond whole tögrögs. A detour the
 * driver makes to fetch someone is not charged. Waiting is free for 3 minutes,
 * then 500₮ for each full minute, without a cap. The platform keeps 10% of
 * each fare; the driver gets the rest. The old cost-sharing cap (driver income
 * ≤ the car's 500₮/km cost) no longer applies; vehicleCost is still reported.
 */
export const PRICING_PARAMETERS = { vehicleCostPerKm: 500, farePerKm: 800, taxiBenchmarkPerKm: 2000, platformFeeRate: 0.10, waitingFeeMnt: 500, freeWaitingMinutes: 3 } as const;
export type PricingInput = { passengerCount: number; sharedDistanceKm: number; additionalDetourKm: number; waitingMinutes?: number };
export type PricingResult = { farePerPassenger: number; vehicleCost: number; driverRevenue: number; platformRevenue: number; passengerSavings: number; waitingFee: number };
function assertNonNegative(value: number, label: string): void { if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be a non-negative finite value`); }

/** 800₮ × km ridden, in whole tögrögs. */
export function rideFare(sharedDistanceKm: number): number {
  assertNonNegative(sharedDistanceKm, 'Shared distance');
  return Math.round(PRICING_PARAMETERS.farePerKm * sharedDistanceKm);
}

/** 500₮ for each full minute after the 3 free ones. */
export function waitingFee(waitingMinutes: number): number {
  assertNonNegative(waitingMinutes, 'Waiting minutes');
  const charged = Math.floor(waitingMinutes - PRICING_PARAMETERS.freeWaitingMinutes);
  return charged > 0 ? charged * PRICING_PARAMETERS.waitingFeeMnt : 0;
}

/**
 * One passenger's fare. `passengerCount` no longer changes the fare; it gives
 * the driver's total for that many passengers riding the same distance.
 */
export function calculatePassengerFare(input: PricingInput): PricingResult {
  if (!Number.isInteger(input.passengerCount) || input.passengerCount < 1) throw new Error('Passenger count must be a positive integer');
  assertNonNegative(input.sharedDistanceKm, 'Shared distance'); assertNonNegative(input.additionalDetourKm, 'Additional detour'); assertNonNegative(input.waitingMinutes ?? 0, 'Waiting minutes');
  const fee = waitingFee(input.waitingMinutes ?? 0);
  const farePerPassenger = rideFare(input.sharedDistanceKm) + fee;
  const grossRevenue = farePerPassenger * input.passengerCount;
  const platformRevenue = Math.round(grossRevenue * PRICING_PARAMETERS.platformFeeRate);
  return {
    farePerPassenger,
    vehicleCost: Math.round(PRICING_PARAMETERS.vehicleCostPerKm * (input.sharedDistanceKm + input.additionalDetourKm)),
    driverRevenue: grossRevenue - platformRevenue,
    platformRevenue,
    passengerSavings: Math.round(PRICING_PARAMETERS.taxiBenchmarkPerKm * input.sharedDistanceKm) - farePerPassenger,
    waitingFee: fee,
  };
}
export function calculateAdjustment(previousFare: number, currentFare: number): number { assertNonNegative(previousFare, 'Previous fare'); assertNonNegative(currentFare, 'Current fare'); return currentFare - previousFare; }

export type SegmentInput = {
  distanceKm: number;
  passengerIds: readonly string[];
};

export type SegmentedPricingInput = {
  segments: readonly SegmentInput[];
  additionalDetourKm: number;
};

export type SegmentedPricingResult = {
  fareByPassenger: Readonly<Record<string, number>>;
  vehicleCost: number;
  driverRevenue: number;
  platformRevenue: number;
};

/** Each passenger pays 800₮ for every km of the segments they ride; the detour is not charged. */
export function calculateSegmentedFares(input: SegmentedPricingInput): SegmentedPricingResult {
  assertNonNegative(input.additionalDetourKm, 'Additional detour');
  if (input.segments.length === 0) throw new Error('At least one route segment is required');

  const kmByPassenger = new Map<string, number>();
  let sharedDistanceKm = 0;
  for (const segment of input.segments) {
    assertNonNegative(segment.distanceKm, 'Segment distance');
    const uniquePassengers = [...new Set(segment.passengerIds)];
    if (uniquePassengers.length === 0) throw new Error('Every segment must have at least one passenger');
    if (uniquePassengers.some((id) => id.trim().length === 0)) throw new Error('Passenger ids must not be empty');
    sharedDistanceKm += segment.distanceKm;
    for (const passengerId of uniquePassengers) kmByPassenger.set(passengerId, (kmByPassenger.get(passengerId) ?? 0) + segment.distanceKm);
  }

  const fareByPassenger: Record<string, number> = {};
  for (const [passengerId, km] of kmByPassenger) fareByPassenger[passengerId] = rideFare(km);
  const grossRevenue = Object.values(fareByPassenger).reduce((sum, fare) => sum + fare, 0);
  const platformRevenue = Math.round(grossRevenue * PRICING_PARAMETERS.platformFeeRate);
  return {
    fareByPassenger,
    vehicleCost: Math.round(PRICING_PARAMETERS.vehicleCostPerKm * (sharedDistanceKm + input.additionalDetourKm)),
    driverRevenue: grossRevenue - platformRevenue,
    platformRevenue,
  };
}

export type FareAdjustment = {
  idempotencyKey: string;
  amountMnt: number;
  kind: 'CHARGE' | 'REFUND' | 'NONE';
  shouldIssueRefund: boolean;
};

export function createFareAdjustment(input: {
  bookingId: string;
  previousFareMnt: number;
  currentFareMnt: number;
  paymentStatus: 'UNPAID' | 'PENDING' | 'PAID' | 'PARTIALLY_REFUNDED' | 'REFUNDED';
  existingIdempotencyKeys?: readonly string[];
}): FareAdjustment {
  const amountMnt = calculateAdjustment(input.previousFareMnt, input.currentFareMnt);
  const idempotencyKey = `${input.bookingId}:${input.previousFareMnt}:${input.currentFareMnt}`;
  if (input.existingIdempotencyKeys?.includes(idempotencyKey)) {
    return { idempotencyKey, amountMnt: 0, kind: 'NONE', shouldIssueRefund: false };
  }
  const kind = amountMnt > 0 ? 'CHARGE' : amountMnt < 0 ? 'REFUND' : 'NONE';
  return { idempotencyKey, amountMnt, kind, shouldIssueRefund: kind === 'REFUND' && input.paymentStatus === 'PAID' };
}
