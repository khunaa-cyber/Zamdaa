export const CO2_PARAMETERS = { fuelConsumptionLitersPerKm: 0.09, fuelEmissionFactorKgPerLiter: 2.31, emissionPerKmKg: 0.2079 } as const;
export type Counterfactual = 'taxi' | 'private_car' | 'bus' | 'walking' | 'no_trip';
export type ImpactInput = { passengerCount: number; avoidedVehicleKm: number; additionalVehicleKm: number; digitalFootprintKg: number; counterfactual: Counterfactual };
export function calculateRouteImpact(input: ImpactInput): { grossAvoidedCO2: number; additionalDrivingCO2: number; netTransportCO2: number; netProjectCO2: number } {
  if (!Number.isInteger(input.passengerCount) || input.passengerCount < 1) throw new Error('Passenger count must be a positive integer');
  for (const [label, value] of Object.entries({ avoidedVehicleKm: input.avoidedVehicleKm, additionalVehicleKm: input.additionalVehicleKm, digitalFootprintKg: input.digitalFootprintKg })) if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be a non-negative finite value`);
  const avoidsPrivateVehicle = input.counterfactual === 'taxi' || input.counterfactual === 'private_car';
  const grossAvoidedCO2 = (avoidsPrivateVehicle ? input.avoidedVehicleKm : 0) * CO2_PARAMETERS.emissionPerKmKg;
  const additionalDrivingCO2 = input.additionalVehicleKm * CO2_PARAMETERS.emissionPerKmKg;
  const netTransportCO2 = grossAvoidedCO2 - additionalDrivingCO2;
  return { grossAvoidedCO2, additionalDrivingCO2, netTransportCO2, netProjectCO2: netTransportCO2 - input.digitalFootprintKg };
}

export type PassengerCounterfactual = {
  passengerId: string;
  mode: Counterfactual;
  avoidedVehicleKm: number;
  sharedVehicleTripKey?: string;
};

export function calculatePassengerRouteImpact(input: {
  passengers: readonly PassengerCounterfactual[];
  actualAdditionalVehicleKm: number;
  allocatedDigitalFootprintKg: number;
}): ReturnType<typeof calculateRouteImpact> {
  if (input.passengers.length === 0) throw new Error('At least one passenger is required');
  const countedTrips = new Map<string, number>();
  let avoidedVehicleKm = 0;
  for (const passenger of input.passengers) {
    if (!passenger.passengerId.trim()) throw new Error('Passenger id must not be empty');
    if (!Number.isFinite(passenger.avoidedVehicleKm) || passenger.avoidedVehicleKm < 0) throw new Error('Avoided vehicle distance must be non-negative');
    if (passenger.mode !== 'taxi' && passenger.mode !== 'private_car') continue;
    if (passenger.sharedVehicleTripKey) {
      const previous = countedTrips.get(passenger.sharedVehicleTripKey) ?? 0;
      countedTrips.set(passenger.sharedVehicleTripKey, Math.max(previous, passenger.avoidedVehicleKm));
    } else {
      avoidedVehicleKm += passenger.avoidedVehicleKm;
    }
  }
  avoidedVehicleKm += [...countedTrips.values()].reduce((sum, distance) => sum + distance, 0);
  return calculateRouteImpact({
    passengerCount: input.passengers.length,
    avoidedVehicleKm,
    additionalVehicleKm: input.actualAdditionalVehicleKm,
    digitalFootprintKg: input.allocatedDigitalFootprintKg,
    counterfactual: 'private_car',
  });
}
