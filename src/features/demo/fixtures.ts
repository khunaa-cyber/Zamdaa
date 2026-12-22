import { calculatePassengerFare } from '@domain/engines/pricing';

import type { DriverSummary } from '@/features/drivers/types';
import type { GeoPoint } from '@/features/maps/types';
import { ubLandmarks as L } from '@/features/maps/ub-landmarks';

/** Demo drivers, shaped like live routes (with a gender only for display). */
export type DemoDriver = DriverSummary & { gender?: 'female' | 'male' };

export type DemoPaymentMethod = 'qpay' | 'cash';
export type ImpactAnswer = 'taxi' | 'private_car' | 'bus' | 'walking' | 'no_trip';

export const demoPassenger = {
  id: 'passenger-demo-1',
  name: 'Сараа',
  rating: 4.8,
  completedTrips: 18,
} as const;

/**
 * Demo routes through real landmarks (straight lines between them, not street
 * geometry): passengers walk to them like a published route.
 */
const westToCentre: GeoPoint[] = [
  { latitude: 47.923, longitude: 106.872 }, // 3, 4-р хороолол
  { latitude: 47.9135, longitude: 106.883 }, // Баянгол
  L.ubDepartmentStore.location,
  L.stateDepartmentStore.location,
  L.sukhbaatarSquare.location,
  { latitude: 47.9225, longitude: 106.9215 }, // МУИС
];
const centreToZaisan: GeoPoint[] = [
  L.sukhbaatarSquare.location,
  L.shangriLa.location,
  { latitude: 47.9, longitude: 106.918 },
  { latitude: 47.8795, longitude: 106.915 }, // Зайсан
];
const eastToWest: GeoPoint[] = [
  { latitude: 47.918, longitude: 106.975 }, // Баянзүрх товчоо
  L.cancerCenter.location,
  L.shangriLa.location,
  L.stateDepartmentStore.location,
  { latitude: 47.9135, longitude: 106.883 }, // Баянгол
];
const centreToWest: GeoPoint[] = [...westToCentre].reverse();
const zaisanToCentre: GeoPoint[] = [...centreToZaisan].reverse();
const westToEast: GeoPoint[] = [...eastToWest].reverse();
const withRoute = (path: GeoPoint[], from: string, to: string) => ({ path, route: { origin: path[0], destination: path[path.length - 1] }, routeName: { from, to } });

export const demoDrivers: readonly DemoDriver[] = [
  {
    id: 'driver-demo-1',
    name: 'Батболд',
    rating: 4.9,
    vehicle: 'Toyota Prius 30 · Цагаан',
    plateNumber: '32 УНА',
    availableSeats: 2,
    arrivalMinutes: 4,
    sharedDistanceKm: 12.4,
    additionalDetourKm: 0.8,
    completedTrips: 246,
    verified: true,
    gender: 'male',
    ...withRoute(westToCentre, '3, 4-р хороолол', 'МУИС'),
  },
  {
    id: 'driver-demo-2',
    name: 'Ууганбаяр',
    rating: 4.8,
    vehicle: 'Hyundai Tucson · Саарал',
    plateNumber: '77 УНA',
    availableSeats: 3,
    arrivalMinutes: 7,
    sharedDistanceKm: 14.1,
    additionalDetourKm: 1.1,
    completedTrips: 184,
    verified: true,
    gender: 'male',
    ...withRoute(centreToZaisan, 'Сүхбаатарын талбай', 'Зайсан'),
  },
  {
    id: 'driver-demo-3',
    name: 'Солонго',
    rating: 4.9,
    vehicle: 'Toyota Aqua · Цэнхэр',
    plateNumber: '45 УБТ',
    availableSeats: 2,
    arrivalMinutes: 9,
    sharedDistanceKm: 12.9,
    additionalDetourKm: 1.3,
    completedTrips: 97,
    verified: true,
    gender: 'female',
    ...withRoute(eastToWest, 'Баянзүрх товчоо', 'Баянгол'),
  },
  // The same corridors the other way, so the saved places (home, work) find a car from the centre too.
  {
    id: 'driver-demo-4',
    name: 'Номин',
    rating: 5.0,
    vehicle: 'Toyota Axio · Цагаан',
    plateNumber: '18 УБР',
    availableSeats: 3,
    arrivalMinutes: 5,
    sharedDistanceKm: 11.8,
    additionalDetourKm: 0.6,
    completedTrips: 132,
    verified: true,
    gender: 'female',
    ...withRoute(centreToWest, 'МУИС', '3, 4-р хороолол'),
  },
  {
    id: 'driver-demo-5',
    name: 'Төгөлдөр',
    rating: 4.7,
    vehicle: 'Toyota Prius 41 · Мөнгөлөг',
    plateNumber: '61 УНЕ',
    availableSeats: 1,
    arrivalMinutes: 6,
    sharedDistanceKm: 9.6,
    additionalDetourKm: 0.9,
    completedTrips: 58,
    verified: true,
    gender: 'male',
    ...withRoute(zaisanToCentre, 'Зайсан', 'Сүхбаатарын талбай'),
  },
  {
    id: 'driver-demo-6',
    name: 'Сарнай',
    rating: 4.8,
    vehicle: 'Toyota Aqua · Хар',
    plateNumber: '09 УБӨ',
    availableSeats: 2,
    arrivalMinutes: 8,
    sharedDistanceKm: 13.2,
    additionalDetourKm: 1.0,
    completedTrips: 21,
    verified: false,
    gender: 'female',
    ...withRoute(westToEast, 'Баянгол', 'Баянзүрх товчоо'),
  },
];

export const demoLocations = [
  'Гэр · 3-р хороолол, 14-р байр',
  'Сургууль · МУИС, 2-р байр',
  'Ажил · Шангри-Ла төв',
  'Эрдэнэ хотхон',
] as const;

export const demoRoute = {
  pickup: '3-р хороолол, 14-р байр',
  destination: 'Эрдэнэ хотхон',
  departureTime: '09:40',
  ridePin: '4712',
  taxiBenchmarkMnt: 24_800,
} as const;

export const selectedDemoDriver = demoDrivers[0];

export const demoFare = calculatePassengerFare({
  passengerCount: 2,
  sharedDistanceKm: selectedDemoDriver.sharedDistanceKm,
  additionalDetourKm: selectedDemoDriver.additionalDetourKm,
});

export const impactOptions: readonly { value: ImpactAnswer; label: string }[] = [
  { value: 'taxi', label: 'Такси' },
  { value: 'private_car', label: 'Хувийн машин' },
  { value: 'bus', label: 'Автобус' },
  { value: 'walking', label: 'Алхах' },
  { value: 'no_trip', label: 'Явахгүй байсан' },
] as const;

// Synthetic week matching the Figma "Орлого ба нөхөлт" example: 10 trips, 12
// passengers, 6 km each, fuel 130.5 km × 300₮ (see docs and spec calculation).
export const driverEarnings = {
  weeklyMnt: 30_240,
  fuelCostMnt: 39_100,
  fuelCoveragePercent: 77,
  completedRides: 10,
  passengers: 12,
  refundMnt: 0,
  estimatedCo2Kg: 9.0,
  dailyMnt: [6_480, 6_840, 3_240, 6_840, 6_840, 0, 0],
} as const;

export const demoVerificationSteps = [
  { id: 'identity', title: 'Иргэний үнэмлэх', description: 'Демо иргэний үнэмлэхийн мэдээлэл шалгана.' },
  { id: 'license', title: 'Жолооны үнэмлэх', description: 'Демо жолооны эрх хүчинтэй эсэхийг шалгана.' },
  { id: 'vehicle', title: 'Тээврийн хэрэгслийн гэрчилгээ', description: 'Демо тээврийн хэрэгслийн бүртгэл шалгана.' },
  { id: 'insurance', title: 'Хариуцлагын даатгал', description: 'Демо даатгалын хүчинтэй хугацааг шалгана.' },
  { id: 'selfie', title: 'Нүүр баталгаажуулалт', description: 'Демо зураг ашиглан эзэмшигчийг баталгаажуулна.' },
] as const;
