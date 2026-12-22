import { calculateRouteImpact } from '@domain/engines/co2';
import { calculatePassengerFare, PRICING_PARAMETERS } from '@domain/engines/pricing';

import { demoPassenger } from '@/features/demo/fixtures';
import type { ProfileDetails, ProfileView, TripRecord, TripRole, TripStatus } from './types';

/** Seeded passenger account in scripts/seed-supabase-demo.sql (no auth in demo mode). */
export const demoProfileId = '10000000-0000-4000-8000-000000000002';

export const demoProfileDetails: ProfileDetails = {
  fullName: demoPassenger.name,
  phone: '99112289',
  gender: 'female',
};

export const demoProfile: ProfileView = {
  ...demoProfileDetails,
  id: demoProfileId,
  rating: demoPassenger.rating,
  isVerified: false,
  isAdmin: false,
};

export const demoDriverVehicle = {
  model: 'Toyota Prius 30 · Цагаан',
  plateNumber: '32 УНА',
  seats: 3,
} as const;

type TripSeed = {
  id: string;
  role: TripRole;
  from: string;
  to: string;
  dateIso: string;
  distanceKm: number;
  detourKm: number;
  passengers: number;
  counterpartName: string;
  status: TripStatus;
};

function buildTrip(seed: TripSeed): TripRecord {
  const fare = calculatePassengerFare({
    passengerCount: seed.passengers,
    sharedDistanceKm: seed.distanceKm,
    additionalDetourKm: seed.detourKm,
  });
  const impact = calculateRouteImpact({
    passengerCount: seed.role === 'driver' ? seed.passengers : 1,
    avoidedVehicleKm: seed.distanceKm,
    additionalVehicleKm: seed.detourKm,
    digitalFootprintKg: 0.02,
    counterfactual: 'taxi',
  });
  return {
    id: seed.id,
    role: seed.role,
    from: seed.from,
    to: seed.to,
    dateIso: seed.dateIso,
    amountMnt: seed.role === 'driver' ? fare.driverRevenue : fare.farePerPassenger,
    taxiBenchmarkMnt: PRICING_PARAMETERS.taxiBenchmarkPerKm * seed.distanceKm,
    co2SavedKg: Math.max(0, impact.netProjectCO2),
    seats: seed.passengers,
    counterpartName: seed.counterpartName,
    status: seed.status,
  };
}

const tripSeeds: readonly TripSeed[] = [
  { id: 'trip-1', role: 'passenger', from: '3-р хороолол', to: 'Эрдэнэ хотхон', dateIso: '2026-12-07T09:40:00', distanceKm: 12.4, detourKm: 0.8, passengers: 2, counterpartName: 'Батболд', status: 'completed' },
  { id: 'trip-2', role: 'driver', from: 'Баянгол', to: 'Яармаг', dateIso: '2026-12-06T18:15:00', distanceKm: 9.6, detourKm: 0.6, passengers: 3, counterpartName: '3 зорчигч', status: 'completed' },
  { id: 'trip-3', role: 'passenger', from: 'МУИС, 2-р байр', to: 'Шангри-Ла төв', dateIso: '2026-12-05T08:10:00', distanceKm: 4.2, detourKm: 0.3, passengers: 2, counterpartName: 'Ууганбаяр', status: 'completed' },
  { id: 'trip-4', role: 'passenger', from: 'Зайсан', to: '100 айл', dateIso: '2026-12-03T17:30:00', distanceKm: 7.8, detourKm: 0.5, passengers: 3, counterpartName: 'Батболд', status: 'cancelled' },
  { id: 'trip-5', role: 'driver', from: 'Мишээл экспо', to: 'Эм Эс Эм', dateIso: '2026-12-02T08:05:00', distanceKm: 6.1, detourKm: 0.4, passengers: 2, counterpartName: '2 зорчигч', status: 'completed' },
  { id: 'trip-6', role: 'passenger', from: 'Хүннү молл', to: '3-р хороолол', dateIso: '2026-11-29T19:20:00', distanceKm: 10.3, detourKm: 0.9, passengers: 2, counterpartName: 'Ууганбаяр', status: 'completed' },
];

export const demoTripHistory: readonly TripRecord[] = tripSeeds.map(buildTrip);
