export const CO2_PARAMETERS = {
  fuelConsumptionLitersPerKm: 0.09,
  fuelEmissionFactorKgPerLiter: 2.31,
  emissionPerKmKg: 0.09 * 2.31,
} as const;

export type Counterfactual = 'taxi' | 'private_car' | 'bus' | 'walking' | 'no_trip';

export type ImpactInput = {
  passengerCount: number;
  avoidedVehicleKm: number;
  additionalVehicleKm: number;
  digitalFootprintKg: number;
  counterfactual: Counterfactual;
};

export function calculateRouteImpact(input: ImpactInput): {
  grossAvoidedCO2: number;
  additionalDrivingCO2: number;
  netTransportCO2: number;
  netProjectCO2: number;
} {
  if (!Number.isInteger(input.passengerCount) || input.passengerCount < 1) throw new Error('Passenger count must be a positive integer');
  for (const [label, value] of Object.entries({ avoidedVehicleKm: input.avoidedVehicleKm, additionalVehicleKm: input.additionalVehicleKm, digitalFootprintKg: input.digitalFootprintKg })) {
    if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be a non-negative finite value`);
  }
  const avoidsPrivateVehicle = input.counterfactual === 'taxi' || input.counterfactual === 'private_car';
  const vehicleKm = avoidsPrivateVehicle ? input.avoidedVehicleKm : 0;
  const grossAvoidedCO2 = vehicleKm * CO2_PARAMETERS.emissionPerKmKg;
  const additionalDrivingCO2 = input.additionalVehicleKm * CO2_PARAMETERS.emissionPerKmKg;
  const netTransportCO2 = grossAvoidedCO2 - additionalDrivingCO2;
  return {
    grossAvoidedCO2,
    additionalDrivingCO2,
    netTransportCO2,
    netProjectCO2: netTransportCO2 - input.digitalFootprintKg,
  };
}
