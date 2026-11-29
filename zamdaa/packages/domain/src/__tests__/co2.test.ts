import { describe, expect, it } from 'vitest';
import { calculatePassengerRouteImpact, calculateRouteImpact } from '../engines/co2';

describe('CO2 impact', () => {
  it.each(['taxi', 'private_car'] as const)('%s replacement creates avoided emissions', (counterfactual) => {
    const result = calculateRouteImpact({ passengerCount: 1, avoidedVehicleKm: 10, additionalVehicleKm: 1, digitalFootprintKg: 0, counterfactual });
    expect(result.grossAvoidedCO2).toBeGreaterThan(0);
  });

  it.each(['bus', 'walking', 'no_trip'] as const)('%s replacement has no avoided private-car emissions', (counterfactual) => {
    const result = calculateRouteImpact({ passengerCount: 1, avoidedVehicleKm: 10, additionalVehicleKm: 1, digitalFootprintKg: 0, counterfactual });
    expect(result.grossAvoidedCO2).toBe(0);
  });

  it('keeps negative impact instead of clamping it', () => {
    expect(calculateRouteImpact({ passengerCount: 1, avoidedVehicleKm: 1, additionalVehicleKm: 10, digitalFootprintKg: 0.1, counterfactual: 'walking' }).netProjectCO2).toBeLessThan(0);
  });

  it('deducts digital footprint from project impact', () => {
    const withoutDigital = calculateRouteImpact({ passengerCount: 1, avoidedVehicleKm: 10, additionalVehicleKm: 0, digitalFootprintKg: 0, counterfactual: 'taxi' });
    const withDigital = calculateRouteImpact({ passengerCount: 1, avoidedVehicleKm: 10, additionalVehicleKm: 0, digitalFootprintKg: 0.25, counterfactual: 'taxi' });
    expect(withoutDigital.netProjectCO2 - withDigital.netProjectCO2).toBeCloseTo(0.25);
  });

  it('counts a shared counterfactual vehicle trip once and detour once', () => {
    const result = calculatePassengerRouteImpact({
      passengers: [
        { passengerId: 'p1', mode: 'private_car', avoidedVehicleKm: 10, sharedVehicleTripKey: 'family-car' },
        { passengerId: 'p2', mode: 'private_car', avoidedVehicleKm: 8, sharedVehicleTripKey: 'family-car' },
      ],
      actualAdditionalVehicleKm: 1,
      allocatedDigitalFootprintKg: 0,
    });
    expect(result.grossAvoidedCO2).toBeCloseTo(10 * 0.2079);
    expect(result.additionalDrivingCO2).toBeCloseTo(0.2079);
  });
});
