export const PRICING_PARAMETERS = {
  vehicleCostPerKm: 500,
  baseFarePerKm: 600,
  taxiBenchmarkPerKm: 2000,
  platformFeeRate: 0.10,
  roundingUnit: 100,
  waitingFeeMnt: 500,
  freeWaitingMinutes: 3,
} as const;

export type PricingInput = {
  passengerCount: number;
  sharedDistanceKm: number;
  additionalDetourKm: number;
  waitingMinutes?: number;
};

export type PricingResult = {
  farePerPassenger: number;
  vehicleCost: number;
  maximumFarePerPassenger: number;
  driverRevenue: number;
  platformRevenue: number;
  passengerSavings: number;
  waitingFee: number;
};

function assertNonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be a non-negative finite value`);
}

export function calculatePassengerFare(input: PricingInput): PricingResult {
  const { passengerCount, sharedDistanceKm, additionalDetourKm, waitingMinutes = 0 } = input;
  if (!Number.isInteger(passengerCount) || passengerCount < 1) throw new Error('Passenger count must be a positive integer');
  assertNonNegative(sharedDistanceKm, 'Shared distance');
  assertNonNegative(additionalDetourKm, 'Additional detour');
  assertNonNegative(waitingMinutes, 'Waiting minutes');

  const distanceCost = PRICING_PARAMETERS.vehicleCostPerKm * (sharedDistanceKm + additionalDetourKm);
  const maximumFarePerPassenger = distanceCost / ((1 - PRICING_PARAMETERS.platformFeeRate) * passengerCount);
  const uncappedFare = PRICING_PARAMETERS.baseFarePerKm * sharedDistanceKm;
  const roundedFare = Math.floor(Math.min(uncappedFare, maximumFarePerPassenger) / PRICING_PARAMETERS.roundingUnit) * PRICING_PARAMETERS.roundingUnit;

  let waitingFee = waitingMinutes > PRICING_PARAMETERS.freeWaitingMinutes
    ? PRICING_PARAMETERS.waitingFeeMnt * Math.floor(waitingMinutes - PRICING_PARAMETERS.freeWaitingMinutes)
    : 0;
  const maximumGrossRevenue = distanceCost / (1 - PRICING_PARAMETERS.platformFeeRate);
  const revenueCapWaitingFee = Math.floor((maximumGrossRevenue / passengerCount - roundedFare) / PRICING_PARAMETERS.roundingUnit) * PRICING_PARAMETERS.roundingUnit;
  waitingFee = Math.max(0, Math.min(waitingFee, revenueCapWaitingFee));

  const farePerPassenger = roundedFare + waitingFee;
  const grossRevenue = farePerPassenger * passengerCount;
  const platformRevenue = Math.round(grossRevenue * PRICING_PARAMETERS.platformFeeRate);
  const driverRevenue = grossRevenue - platformRevenue;

  if (driverRevenue > distanceCost) throw new Error('Driver revenue would exceed the cost-sharing cap');

  return {
    farePerPassenger,
    vehicleCost: distanceCost,
    maximumFarePerPassenger,
    driverRevenue,
    platformRevenue,
    passengerSavings: PRICING_PARAMETERS.taxiBenchmarkPerKm * sharedDistanceKm - farePerPassenger,
    waitingFee,
  };
}

export function calculateAdjustment(previousFare: number, currentFare: number): number {
  assertNonNegative(previousFare, 'Previous fare');
  assertNonNegative(currentFare, 'Current fare');
  return currentFare - previousFare;
}
