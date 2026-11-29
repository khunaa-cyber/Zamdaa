import { describe, expect, it } from 'vitest';
import { calculateRouteImpact } from '../engines/co2';

describe('CO2 engine', () => {
  it('calculates taxi replacement savings', () => {
    const result = calculateRouteImpact({ passengerCount: 2, avoidedVehicleKm: 10, additionalVehicleKm: 1, digitalFootprintKg: 0.01, counterfactual: 'taxi' });
    expect(result.grossAvoidedCO2).toBeGreaterThan(result.additionalDrivingCO2);
  });
  it('does not count bus as avoided private vehicle distance', () => {
    expect(calculateRouteImpact({ passengerCount: 1, avoidedVehicleKm: 10, additionalVehicleKm: 1, digitalFootprintKg: 0, counterfactual: 'bus' }).grossAvoidedCO2).toBe(0);
  });
  it('allows negative net project CO2', () => {
    expect(calculateRouteImpact({ passengerCount: 1, avoidedVehicleKm: 1, additionalVehicleKm: 10, digitalFootprintKg: 0.1, counterfactual: 'walking' }).netProjectCO2).toBeLessThan(0);
  });
});
