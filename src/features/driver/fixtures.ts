/**
 * Synthetic driver-side data for demo mode. No real people, plates or trips.
 * Numbers follow the project spec example (12 km commute, 6 km shared ride).
 */

import { ubLandmarks as L } from '@/features/maps/ub-landmarks';

export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7; // 1 = Даваа … 7 = Ням

export type RecurringRoute = {
  id: string;
  from: string;
  to: string;
  departureTime: string; // HH:MM
  days: readonly Weekday[];
  routeKm: number;
  seats: number;
  maxDetourKm: number;
  active: boolean;
  /** A quick one-time offer ("Хурдан санал"), not a recurring commute. */
  oneOff?: boolean;
  /** Seats still free in the database (reserve_seat decrements it). */
  availableSeats?: number;
  /** Coordinates the driver picked (autocomplete or map tap); saved instead of guessing from the text. */
  fromGeo?: GeoPoint;
  toGeo?: GeoPoint;
  /** The way the driver chose to drive; passengers walk to it. */
  path?: readonly GeoPoint[];
  /** Present when the route lives in Supabase. */
  remote?: { origin: { latitude: number; longitude: number } | null; destination: { latitude: number; longitude: number } | null; departureIso: string; femaleOnly: boolean };
};

export type MapXY = { x: number; y: number };
export type GeoPoint = { latitude: number; longitude: number };

export type DriverPreferences = {
  womenOnlyPassengers: boolean;
  noSmoking: boolean;
  luggageOk: boolean;
};

export type RequestTemplate = {
  id: string;
  passengerName: string;
  gender: 'female' | 'male';
  rating: number;
  trips: number;
  pickup: string;
  dropoff: string;
  sharedKm: number;
  detourKm: number;
  extraMinutes: number;
  /** Position along the driver's route (0 = start, 1 = end). */
  pickupAt: number;
  dropoffAt: number;
  pin: string;
  luggage: boolean;
  /** Straight-line distance from the driver to the pickup stop. */
  stopDistanceKm: number;
  pickupXY: MapXY;
  dropoffXY: MapXY;
  /** Real coordinates for the map (Apple/Google); XY is the drawn fallback. */
  pickupGeo: GeoPoint;
  dropoffGeo: GeoPoint;
  /** Last two digits of a synthetic masked phone number. */
  phoneTail: string;
};

export type HistoryEntry = {
  id: string;
  dayIndex: number; // 0 = Даваа
  /** When the trip ended; the fixed demo week has none. */
  dateIso?: string;
  /** The route this run belongs to (database rows only). */
  routeId?: string;
  /** True when every fare came from the database; false means the app estimated some. */
  settled?: boolean;
  label: string;
  passengers: number;
  noShows: number;
  passengerKm: number;
  vehicleKm: number;
  earningsMnt: number;
  waitingFeeMnt: number;
  /** null until passengers answer the CO₂ survey. */
  co2Kg: number | null;
};

export type DriverDocument = { id: string; title: string; expiresInDays: number };

export const weekdayLabels: Record<Weekday, string> = { 1: 'Да', 2: 'Мя', 3: 'Лх', 4: 'Пү', 5: 'Ба', 6: 'Бя', 7: 'Ня' };

export const demoDriverProfile = {
  name: 'Батболд',
  vehicle: 'Toyota Prius · 12-34 УБА',
  rating: 4.9,
  maxSeats: 4,
} as const;

/** The demo driver's position: Энхтайваны өргөн чөлөө, west of the State Department Store. */
export const driverStartGeo: GeoPoint = { latitude: 47.9145, longitude: 106.885 };

export const defaultRoutes: readonly RecurringRoute[] = [
  { id: 'route-morning', from: 'Гэр — 32-р хороо', to: 'Ажил — Сүхбаатарын талбай', fromGeo: driverStartGeo, toGeo: L.sukhbaatarSquare.location, departureTime: '07:30', days: [1, 2, 3, 4, 5], routeKm: 12, seats: 3, maxDetourKm: 0, active: true },
  { id: 'route-evening', from: 'Ажил — Сүхбаатарын талбай', to: 'Гэр — 32-р хороо', fromGeo: L.sukhbaatarSquare.location, toGeo: driverStartGeo, departureTime: '18:10', days: [1, 2, 3, 4, 5], routeKm: 12, seats: 3, maxDetourKm: 0, active: false },
];

export const defaultPreferences: DriverPreferences = { womenOnlyPassengers: false, noSmoking: true, luggageOk: true };

export const requestTemplates: readonly RequestTemplate[] = [
  { id: 'req-saraa', passengerName: 'Сараа', gender: 'female', rating: 4.8, trips: 36, pickup: L.stateDepartmentStore.name, dropoff: L.cancerCenter.name, sharedKm: 6, detourKm: 1, extraMinutes: 2, pickupAt: 0.4, dropoffAt: 0.6, pin: '4817', luggage: false, stopDistanceKm: 1.6, pickupXY: { x: 0.62, y: 0.4 }, dropoffXY: { x: 0.84, y: 0.64 }, phoneTail: '89', pickupGeo: L.stateDepartmentStore.location, dropoffGeo: L.cancerCenter.location },
  { id: 'req-naraa', passengerName: 'Нараа', gender: 'female', rating: 4.9, trips: 58, pickup: L.ubDepartmentStore.name, dropoff: L.shangriLa.name, sharedKm: 6, detourKm: 0.5, extraMinutes: 1, pickupAt: 0.15, dropoffAt: 0.95, pin: '2650', luggage: true, stopDistanceKm: 1.2, pickupXY: { x: 0.38, y: 0.64 }, dropoffXY: { x: 0.62, y: 0.86 }, phoneTail: '11', pickupGeo: L.ubDepartmentStore.location, dropoffGeo: L.shangriLa.location },
  { id: 'req-temuulen', passengerName: 'Тэмүүлэн', gender: 'male', rating: 4.6, trips: 12, pickup: L.powerPlant3.name, dropoff: L.sukhbaatarSquare.name, sharedKm: 8, detourKm: 1.2, extraMinutes: 3, pickupAt: 0.25, dropoffAt: 0.9, pin: '7391', luggage: false, stopDistanceKm: 2.6, pickupXY: { x: 0.14, y: 0.86 }, dropoffXY: { x: 0.84, y: 0.16 }, phoneTail: '42', pickupGeo: L.powerPlant3.location, dropoffGeo: L.sukhbaatarSquare.location },
  { id: 'req-bilguun', passengerName: 'Билгүүн', gender: 'male', rating: 4.7, trips: 21, pickup: L.ubDepartmentStore.name, dropoff: L.firstCentralHospital.name, sharedKm: 5, detourKm: 0.3, extraMinutes: 1, pickupAt: 0.12, dropoffAt: 0.8, pin: '5108', luggage: false, stopDistanceKm: 1.2, pickupXY: { x: 0.38, y: 0.64 }, dropoffXY: { x: 0.38, y: 0.86 }, phoneTail: '07', pickupGeo: L.ubDepartmentStore.location, dropoffGeo: L.firstCentralHospital.location },
  { id: 'req-anu', passengerName: 'Ану', gender: 'female', rating: 5.0, trips: 9, pickup: L.stateDepartmentStore.name, dropoff: L.sukhbaatarSquare.name, sharedKm: 10, detourKm: 0.2, extraMinutes: 1, pickupAt: 0.42, dropoffAt: 1, pin: '9034', luggage: false, stopDistanceKm: 1.6, pickupXY: { x: 0.62, y: 0.4 }, dropoffXY: { x: 0.84, y: 0.4 }, phoneTail: '63', pickupGeo: L.stateDepartmentStore.location, dropoffGeo: L.sukhbaatarSquare.location },
];

/** Where the demo driver's car sits on the stylised map. */
export const driverStartXY: MapXY = { x: 0.14, y: 0.4 };

// The spec's example week: 10 trips, 12 passengers, 130.5 vehicle-km.
export const baseWeekHistory: readonly HistoryEntry[] = [
  { id: 'h-mon-am', dayIndex: 0, label: '07:30 Гэр → Ажил', passengers: 1, noShows: 0, passengerKm: 6, vehicleKm: 13, earningsMnt: 3240, waitingFeeMnt: 0, co2Kg: 1.02 },
  { id: 'h-mon-pm', dayIndex: 0, label: '18:10 Ажил → Гэр', passengers: 1, noShows: 0, passengerKm: 6, vehicleKm: 13, earningsMnt: 3240, waitingFeeMnt: 0, co2Kg: 1.02 },
  { id: 'h-tue-am', dayIndex: 1, label: '07:30 Гэр → Ажил', passengers: 1, noShows: 0, passengerKm: 6, vehicleKm: 13, earningsMnt: 3240, waitingFeeMnt: 0, co2Kg: -0.23 },
  { id: 'h-tue-pm', dayIndex: 1, label: '18:10 Ажил → Гэр', passengers: 2, noShows: 0, passengerKm: 12, vehicleKm: 13.5, earningsMnt: 3600, waitingFeeMnt: 0, co2Kg: 2.14 },
  { id: 'h-wed-am', dayIndex: 2, label: '07:30 Гэр → Ажил', passengers: 1, noShows: 0, passengerKm: 6, vehicleKm: 13, earningsMnt: 3240, waitingFeeMnt: 0, co2Kg: 1.02 },
  { id: 'h-wed-pm', dayIndex: 2, label: '18:10 Ажил → Гэр', passengers: 0, noShows: 0, passengerKm: 0, vehicleKm: 12, earningsMnt: 0, waitingFeeMnt: 0, co2Kg: 0 },
  { id: 'h-thu-am', dayIndex: 3, label: '07:30 Гэр → Ажил', passengers: 2, noShows: 0, passengerKm: 12, vehicleKm: 13.5, earningsMnt: 3600, waitingFeeMnt: 0, co2Kg: 2.14 },
  { id: 'h-thu-pm', dayIndex: 3, label: '18:10 Ажил → Гэр', passengers: 1, noShows: 0, passengerKm: 6, vehicleKm: 13, earningsMnt: 3240, waitingFeeMnt: 0, co2Kg: 1.02 },
  { id: 'h-fri-am', dayIndex: 4, label: '07:30 Гэр → Ажил', passengers: 1, noShows: 0, passengerKm: 6, vehicleKm: 13, earningsMnt: 3240, waitingFeeMnt: 0, co2Kg: 1.02 },
  { id: 'h-fri-pm', dayIndex: 4, label: '18:10 Ажил → Гэр', passengers: 2, noShows: 0, passengerKm: 12, vehicleKm: 13.5, earningsMnt: 3600, waitingFeeMnt: 0, co2Kg: -0.35 },
];

export const defaultDocuments: readonly DriverDocument[] = [
  { id: 'insurance', title: 'Жолоочийн хариуцлагын даатгал', expiresInDays: 9 },
  { id: 'license', title: 'Жолооны үнэмлэх', expiresInDays: 412 },
  { id: 'vehicle', title: 'Тээврийн хэрэгслийн гэрчилгээ', expiresInDays: 180 },
];
