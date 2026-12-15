import { calculateRouteImpact } from '@domain/engines/co2';
import { calculatePassengerFare, PRICING_PARAMETERS, type PricingResult } from '@domain/engines/pricing';

import { demoDrivers, selectedDemoDriver, type DemoDriver, type ImpactAnswer } from './fixtures';

/** Demo assumption shown in the UI: the seat is shared with one other passenger. */
export const DEMO_PASSENGER_COUNT = 2;
/** AI-92 3,330₮/L × 0.09 L/km (project spec). */
export const FUEL_COST_PER_KM = 300;
export const DIGITAL_FOOTPRINT_KG = 0.02;
/** Default length of the driver's own commute in demo mode. */
export const DEMO_DRIVER_ROUTE_KM = 12;

export function calculateDemoFare(distanceKm?: number, detourKm = selectedDemoDriver.additionalDetourKm, passengerCount = DEMO_PASSENGER_COUNT): PricingResult {
  return calculatePassengerFare({
    passengerCount,
    sharedDistanceKm: distanceKm ?? selectedDemoDriver.sharedDistanceKm,
    additionalDetourKm: detourKm,
  });
}

export function findDemoDriver(driverId: string | null): DemoDriver {
  return demoDrivers.find((driver) => driver.id === driverId) ?? selectedDemoDriver;
}

export type TripQuote = PricingResult & {
  distanceKm: number;
  detourKm: number;
  passengerCount: number;
  taxiMnt: number;
  driverSharePerPassenger: number;
  platformFeePerPassenger: number;
};

/** Single fare source for matches, active ride, checkout and receipt. */
export function quoteTrip(driver: DemoDriver, routeDistanceKm?: number): TripQuote {
  const distanceKm = routeDistanceKm ?? driver.sharedDistanceKm;
  const passengerCount = driver.sharedBy ?? DEMO_PASSENGER_COUNT;
  const fare = calculateDemoFare(distanceKm, driver.additionalDetourKm, passengerCount);
  const platformFeePerPassenger = Math.round(fare.farePerPassenger * PRICING_PARAMETERS.platformFeeRate);
  return {
    ...fare,
    distanceKm,
    detourKm: driver.additionalDetourKm,
    passengerCount,
    taxiMnt: Math.round(PRICING_PARAMETERS.taxiBenchmarkPerKm * distanceKm),
    platformFeePerPassenger,
    driverSharePerPassenger: fare.farePerPassenger - platformFeePerPassenger,
  };
}

/** Net CO₂ for this passenger's trip from the survey answer (negative values kept). */
export function calculateTripImpactKg(answer: ImpactAnswer, distanceKm: number, detourKm: number): number {
  return calculateRouteImpact({
    passengerCount: 1,
    avoidedVehicleKm: distanceKm,
    additionalVehicleKm: detourKm,
    digitalFootprintKg: DIGITAL_FOOTPRINT_KG,
    counterfactual: answer,
  }).netProjectCO2;
}

/** Detour first (as the matcher ranks); with "women only" female drivers come first. */
export function rankDemoDrivers(drivers: readonly DemoDriver[], womenOnly: boolean): DemoDriver[] {
  return [...drivers].sort((a, b) =>
    (womenOnly ? Number(b.gender === 'female') - Number(a.gender === 'female') : 0)
    || a.additionalDetourKm - b.additionalDetourKm
    || a.arrivalMinutes - b.arrivalMinutes);
}

export type DriverRouteEstimate = {
  minPassengers: number;
  maxPassengers: number;
  minRevenueMnt: number;
  maxRevenueMnt: number;
  minFuelCostMnt: number;
  maxFuelCostMnt: number;
  minCoveragePercent: number;
  maxCoveragePercent: number;
};

/**
 * Driver-side estimate for "Маршрут нийтлэх": passengers ride half of the driver's
 * commute and each extra passenger adds ~0.5 km detour (capped by the driver's limit).
 */
export function estimateDriverRoute(input: { routeKm?: number; seats: number; maxDetourKm: number }): DriverRouteEstimate {
  const routeKm = input.routeKm ?? DEMO_DRIVER_ROUTE_KM;
  const sharedKm = routeKm / 2;
  const maxPassengers = Math.max(1, Math.min(input.seats, 2));
  const revenueFor = (passengers: number) => {
    const detourKm = Math.min(input.maxDetourKm, 0.5 + 0.5 * passengers);
    const fare = calculatePassengerFare({ passengerCount: passengers, sharedDistanceKm: sharedKm, additionalDetourKm: detourKm });
    const fuelCost = Math.round((routeKm + detourKm) * FUEL_COST_PER_KM);
    return { revenue: fare.driverRevenue, fuelCost, coverage: Math.round((100 * fare.driverRevenue) / fuelCost) };
  };
  const low = revenueFor(1);
  const high = revenueFor(maxPassengers);
  return {
    minPassengers: 1,
    maxPassengers,
    minRevenueMnt: low.revenue,
    maxRevenueMnt: high.revenue,
    minFuelCostMnt: low.fuelCost,
    maxFuelCostMnt: high.fuelCost,
    minCoveragePercent: Math.min(low.coverage, high.coverage),
    maxCoveragePercent: Math.max(low.coverage, high.coverage),
  };
}
