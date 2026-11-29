import { calculateRouteImpact } from '@domain/engines/co2';
import { calculatePassengerFare } from '@domain/engines/pricing';

export type DemoDriver = {
  id: string;
  name: string;
  rating: number;
  vehicle: string;
  plateNumber: string;
  availableSeats: number;
  arrivalMinutes: number;
  sharedDistanceKm: number;
  additionalDetourKm: number;
  completedTrips: number;
  verified: boolean;
};

export type DemoPaymentMethod = 'qpay' | 'cash';
export type ImpactAnswer = 'taxi' | 'private_car' | 'bus' | 'walking' | 'no_trip';

export const demoPassenger = {
  id: 'passenger-demo-1',
  name: 'Сараа',
  rating: 4.8,
  completedTrips: 18,
} as const;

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
  },
] as const;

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

export const demoImpactByAnswer: Record<ImpactAnswer, number> = {
  taxi: calculateRouteImpact({
    passengerCount: 1,
    avoidedVehicleKm: selectedDemoDriver.sharedDistanceKm,
    additionalVehicleKm: selectedDemoDriver.additionalDetourKm,
    digitalFootprintKg: 0.02,
    counterfactual: 'taxi',
  }).netProjectCO2,
  private_car: calculateRouteImpact({
    passengerCount: 1,
    avoidedVehicleKm: selectedDemoDriver.sharedDistanceKm,
    additionalVehicleKm: selectedDemoDriver.additionalDetourKm,
    digitalFootprintKg: 0.02,
    counterfactual: 'private_car',
  }).netProjectCO2,
  bus: calculateRouteImpact({
    passengerCount: 1,
    avoidedVehicleKm: selectedDemoDriver.sharedDistanceKm,
    additionalVehicleKm: selectedDemoDriver.additionalDetourKm,
    digitalFootprintKg: 0.02,
    counterfactual: 'bus',
  }).netProjectCO2,
  walking: calculateRouteImpact({
    passengerCount: 1,
    avoidedVehicleKm: selectedDemoDriver.sharedDistanceKm,
    additionalVehicleKm: selectedDemoDriver.additionalDetourKm,
    digitalFootprintKg: 0.02,
    counterfactual: 'walking',
  }).netProjectCO2,
  no_trip: calculateRouteImpact({
    passengerCount: 1,
    avoidedVehicleKm: selectedDemoDriver.sharedDistanceKm,
    additionalVehicleKm: selectedDemoDriver.additionalDetourKm,
    digitalFootprintKg: 0.02,
    counterfactual: 'no_trip',
  }).netProjectCO2,
};

export const impactOptions: readonly { value: ImpactAnswer; label: string }[] = [
  { value: 'taxi', label: 'Такси' },
  { value: 'private_car', label: 'Хувийн машин' },
  { value: 'bus', label: 'Автобус' },
  { value: 'walking', label: 'Алхах' },
  { value: 'no_trip', label: 'Явахгүй байсан' },
] as const;

export const driverEarnings = {
  weeklyMnt: 30_240,
  expenseRecoveryPercent: 68,
  completedRides: 12,
  fuelContributionMnt: 22_680,
  refundMnt: 0,
  estimatedCo2Kg: 18.4,
  dailyMnt: [3_600, 5_400, 2_700, 4_500, 5_040, 5_400, 3_600],
} as const;

export const demoVerificationSteps = [
  { id: 'identity', title: 'Иргэний үнэмлэх', description: 'Демо иргэний үнэмлэхийн мэдээлэл шалгана.' },
  { id: 'license', title: 'Жолооны үнэмлэх', description: 'Демо жолооны эрх хүчинтэй эсэхийг шалгана.' },
  { id: 'vehicle', title: 'Тээврийн хэрэгслийн гэрчилгээ', description: 'Демо тээврийн хэрэгслийн бүртгэл шалгана.' },
  { id: 'insurance', title: 'Хариуцлагын даатгал', description: 'Демо даатгалын хүчинтэй хугацааг шалгана.' },
  { id: 'selfie', title: 'Нүүр баталгаажуулалт', description: 'Демо зураг ашиглан эзэмшигчийг баталгаажуулна.' },
] as const;
