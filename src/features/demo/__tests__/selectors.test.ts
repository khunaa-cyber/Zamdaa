import { describe, expect, it } from 'vitest';

import { demoDrivers, selectedDemoDriver } from '../fixtures';
import { calculateTripImpactKg, estimateDriverRoute, findDemoDriver, quoteTrip, rankDemoDrivers } from '../selectors';

describe('quoteTrip', () => {
  it('uses the selected driver detour everywhere (matches = checkout = receipt)', () => {
    const second = demoDrivers[1];
    const quote = quoteTrip(second, 10);
    expect(quote.detourKm).toBe(second.additionalDetourKm);
    expect(quote.driverSharePerPassenger + quote.platformFeePerPassenger).toBe(quote.farePerPassenger);
    expect(quote.taxiMnt).toBe(20_000);
    expect(quote.passengerSavings).toBe(quote.taxiMnt - quote.farePerPassenger);
  });

  it('falls back to the driver distance without a route', () => {
    expect(quoteTrip(selectedDemoDriver).distanceKm).toBe(selectedDemoDriver.sharedDistanceKm);
  });

  it('finds the selected driver or the default one', () => {
    expect(findDemoDriver('driver-demo-2').name).toBe('Ууганбаяр');
    expect(findDemoDriver(null).id).toBe(selectedDemoDriver.id);
  });
});

describe('trip impact', () => {
  it('counts savings only when a taxi/private car was replaced and deducts the detour', () => {
    expect(calculateTripImpactKg('taxi', 6, 1)).toBeCloseTo(5 * 0.2079 - 0.02, 5);
    expect(calculateTripImpactKg('bus', 6, 1)).toBeLessThan(0);
  });
});

describe('rankDemoDrivers', () => {
  it('puts female drivers first when "women only" is on', () => {
    expect(rankDemoDrivers(demoDrivers, true)[0].gender).toBe('female');
  });

  it('otherwise ranks by smallest detour', () => {
    const ranked = rankDemoDrivers(demoDrivers, false);
    expect(ranked.map((driver) => driver.additionalDetourKm)).toEqual([...ranked.map((driver) => driver.additionalDetourKm)].sort((a, b) => a - b));
  });
});

describe('estimateDriverRoute', () => {
  it('estimates 1–2 riders on 6 km at 800₮/km: 4,320–8,640₮ to the driver, 111–213% of fuel', () => {
    const estimate = estimateDriverRoute({ seats: 3, maxDetourKm: 1.5 });
    expect([estimate.minRevenueMnt, estimate.maxRevenueMnt]).toEqual([4320, 8640]);
    expect([estimate.minFuelCostMnt, estimate.maxFuelCostMnt]).toEqual([3900, 4050]);
    expect([estimate.minCoveragePercent, estimate.maxCoveragePercent]).toEqual([111, 213]);
  });

  it('changes with seats and the detour limit', () => {
    const single = estimateDriverRoute({ seats: 1, maxDetourKm: 0.5 });
    expect(single.maxPassengers).toBe(1);
    expect(single.minRevenueMnt).toBe(single.maxRevenueMnt);
  });
});
