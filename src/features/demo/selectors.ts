import { calculatePassengerFare, type PricingResult } from '@domain/engines/pricing';

import { selectedDemoDriver } from './fixtures';

export function calculateDemoFare(distanceKm?: number, detourKm = selectedDemoDriver.additionalDetourKm): PricingResult {
  return calculatePassengerFare({
    passengerCount: 2,
    sharedDistanceKm: distanceKm ?? selectedDemoDriver.sharedDistanceKm,
    additionalDetourKm: detourKm,
  });
}
