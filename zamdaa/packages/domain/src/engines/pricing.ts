export const PRICING_PARAMETERS = { vehicleCostPerKm: 500, baseFarePerKm: 600, taxiBenchmarkPerKm: 2000, platformFeeRate: 0.10, roundingUnit: 100, waitingFeeMnt: 500, freeWaitingMinutes: 3 } as const;
export type PricingInput = { passengerCount: number; sharedDistanceKm: number; additionalDetourKm: number; waitingMinutes?: number };
export type PricingResult = { farePerPassenger: number; vehicleCost: number; maximumFarePerPassenger: number; driverRevenue: number; platformRevenue: number; passengerSavings: number; waitingFee: number };
function assertNonNegative(value: number, label: string): void { if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be a non-negative finite value`); }
export function calculatePassengerFare(input: PricingInput): PricingResult {
  if (!Number.isInteger(input.passengerCount) || input.passengerCount < 1) throw new Error('Passenger count must be a positive integer');
  assertNonNegative(input.sharedDistanceKm, 'Shared distance'); assertNonNegative(input.additionalDetourKm, 'Additional detour'); assertNonNegative(input.waitingMinutes ?? 0, 'Waiting minutes');
  const distanceCost = 500 * (input.sharedDistanceKm + input.additionalDetourKm);
  const maximumFarePerPassenger = distanceCost / (0.9 * input.passengerCount);
  const roundedFare = Math.floor(Math.min(600 * input.sharedDistanceKm, maximumFarePerPassenger) / 100) * 100;
  const eligibleWaitingFee = (input.waitingMinutes ?? 0) > 3 ? 500 * Math.floor((input.waitingMinutes ?? 0) - 3) : 0;
  const waitingLimit = Math.max(0, Math.floor((distanceCost / 0.9 / input.passengerCount - roundedFare) / 100) * 100);
  const waitingFee = Math.min(eligibleWaitingFee, waitingLimit);
  const farePerPassenger = roundedFare + waitingFee;
  const grossRevenue = farePerPassenger * input.passengerCount;
  const platformRevenue = Math.round(grossRevenue * 0.1);
  const driverRevenue = grossRevenue - platformRevenue;
  if (driverRevenue > distanceCost) throw new Error('Driver revenue would exceed the cost-sharing cap');
  return { farePerPassenger, vehicleCost: distanceCost, maximumFarePerPassenger, driverRevenue, platformRevenue, passengerSavings: 2000 * input.sharedDistanceKm - farePerPassenger, waitingFee };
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

export function calculateSegmentedFares(input: SegmentedPricingInput): SegmentedPricingResult {
  assertNonNegative(input.additionalDetourKm, 'Additional detour');
  if (input.segments.length === 0) throw new Error('At least one route segment is required');

  const rawFareByPassenger = new Map<string, number>();
  let sharedDistanceKm = 0;
  for (const segment of input.segments) {
    assertNonNegative(segment.distanceKm, 'Segment distance');
    const uniquePassengers = [...new Set(segment.passengerIds)];
    if (uniquePassengers.length === 0) throw new Error('Every segment must have at least one passenger');
    if (uniquePassengers.some((id) => id.trim().length === 0)) throw new Error('Passenger ids must not be empty');
    sharedDistanceKm += segment.distanceKm;
    const segmentCost = PRICING_PARAMETERS.vehicleCostPerKm * segment.distanceKm;
    const capPerPassenger = segmentCost / ((1 - PRICING_PARAMETERS.platformFeeRate) * uniquePassengers.length);
    const basePerPassenger = PRICING_PARAMETERS.baseFarePerKm * segment.distanceKm;
    const allocation = Math.min(basePerPassenger, capPerPassenger);
    for (const passengerId of uniquePassengers) {
      rawFareByPassenger.set(passengerId, (rawFareByPassenger.get(passengerId) ?? 0) + allocation);
    }
  }

  const detourCost = PRICING_PARAMETERS.vehicleCostPerKm * input.additionalDetourKm;
  const passengers = [...rawFareByPassenger.keys()];
  const detourAllocation = passengers.length === 0 ? 0 : detourCost / ((1 - PRICING_PARAMETERS.platformFeeRate) * passengers.length);
  const fareByPassenger: Record<string, number> = {};
  for (const passengerId of passengers) {
    fareByPassenger[passengerId] = Math.floor(((rawFareByPassenger.get(passengerId) ?? 0) + detourAllocation) / PRICING_PARAMETERS.roundingUnit) * PRICING_PARAMETERS.roundingUnit;
  }

  const grossRevenue = Object.values(fareByPassenger).reduce((sum, fare) => sum + fare, 0);
  const platformRevenue = Math.round(grossRevenue * PRICING_PARAMETERS.platformFeeRate);
  const driverRevenue = grossRevenue - platformRevenue;
  const vehicleCost = PRICING_PARAMETERS.vehicleCostPerKm * (sharedDistanceKm + input.additionalDetourKm);
  if (driverRevenue > vehicleCost) throw new Error('Driver revenue would exceed the aggregate cost-sharing cap');
  return { fareByPassenger, vehicleCost, driverRevenue, platformRevenue };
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
