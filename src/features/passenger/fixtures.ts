import type { DriverSummary } from '@/features/drivers/types';
import type { PlaceSuggestion } from '@/features/maps/types';

function place(id: string, name: string, address: string, latitude: number, longitude: number): PlaceSuggestion {
  return { id: `demo-${id}`, name, address, location: { latitude, longitude } };
}

/** Demo places used when Google Places is not configured, and by the hitch/shared fixtures. */
export const demoPlaces = {
  bayangol: place('bayangol', 'Баянгол', 'Баянгол дүүрэг', 47.9135, 106.883),
  myangat: place('myangat', '120 мянгат', 'Баянгол дүүрэг', 47.906, 106.887),
  misheel: place('misheel', 'Мишээл экспо', 'Хан-Уул дүүрэг', 47.8955, 106.885),
  viva: place('viva', 'Вива Сити', 'Хан-Уул дүүрэг', 47.8875, 106.8905),
  yarmag: place('yarmag', 'Яармаг', 'Хан-Уул дүүрэг', 47.869, 106.828),
  yarmag4: place('yarmag4', 'Яармаг 4-р буудал', 'Хан-Уул дүүрэг', 47.8705, 106.836),
  zaisan: place('zaisan', 'Зайсан', 'Хан-Уул дүүрэг', 47.8795, 106.915),
  ail100: place('ail100', '100 айл', 'Сүхбаатар дүүрэг', 47.9275, 106.935),
  hunnu: place('hunnu', 'Хүннү молл', 'Хан-Уул дүүрэг', 47.8775, 106.851),
  ikhDelguur: place('ikh-delguur', 'Улсын их дэлгүүр', 'Чингэлтэй дүүрэг', 47.915, 106.905),
  bzd: place('bzd', 'Баянзүрх товчоо', 'Баянзүрх дүүрэг', 47.918, 106.975),
  khoroolol: place('khoroolol', '3, 4-р хороолол', 'Баянгол дүүрэг', 47.923, 106.872),
  talbai: place('talbai', 'Сүхбаатарын талбай', 'Сүхбаатар дүүрэг', 47.9187, 106.9176),
  muis: place('muis', 'МУИС, 2-р байр', 'Сүхбаатар дүүрэг', 47.9225, 106.9215),
} as const;

export const demoSearchablePlaces: readonly PlaceSuggestion[] = Object.values(demoPlaces);

export const demoCurrentPlace: PlaceSuggestion = place('current', 'Одоогийн байршил', 'Демо байршил', 47.9124, 106.9234);

/** Shortcuts shown on the destination screen before a place is chosen. */
export const savedPlaces: readonly { icon: 'home' | 'work' | 'bookmark'; place: PlaceSuggestion }[] = [
  { icon: 'home', place: place('saved-home', 'Гэр', 'Баянгол, 3-р хороолол', 47.923, 106.872) },
  { icon: 'work', place: place('saved-work', 'Ажил', 'Сүхбаатарын талбай, Central Tower', 47.9178, 106.9192) },
  { icon: 'bookmark', place: place('saved-zaisan', 'Зайсан', 'Хан-Уул, Зайсан толгой', 47.8795, 106.915) },
];

export const popularPlaces: typeof savedPlaces = [
  { icon: 'bookmark', place: demoPlaces.talbai },
  { icon: 'bookmark', place: demoPlaces.ikhDelguur },
  { icon: 'bookmark', place: demoPlaces.zaisan },
];

export const departureOptions = ['Одоо', '+30 мин', '+60 мин'] as const;

export type DepartureOption = (typeof departureOptions)[number];

/** "Хамтдаа": a fixed shared line, stops in travel order. */
export const sharedLine = {
  name: 'Талбай – Яармаг',
  walkToFirstStopMeters: 460,
  stops: [demoPlaces.bayangol, demoPlaces.myangat, demoPlaces.misheel, demoPlaces.viva] as readonly PlaceSuggestion[],
} as const;

export type HitchOffer = {
  id: string;
  destination: PlaceSuggestion;
  /** Driver's current location (car on the map). */
  carLocation: PlaceSuggestion['location'];
  walkMeters: number;
  seatsTotal: number;
  driver: DriverSummary;
};

function hitchDriver(id: string, name: string, rating: number, vehicle: string, plateNumber: string, availableSeats: number, arrivalMinutes: number, sharedDistanceKm: number): DriverSummary {
  return { id, name, rating, vehicle, plateNumber, availableSeats, arrivalMinutes, sharedDistanceKm, additionalDetourKm: 0.4, completedTrips: 40, verified: true };
}

/** "Дайгдах": drivers already on the road who accept passengers going their way. */
export const hitchOffers: readonly HitchOffer[] = [
  { id: 'hitch-1', destination: demoPlaces.yarmag, carLocation: { latitude: 47.902, longitude: 106.889 }, walkMeters: 150, seatsTotal: 3, driver: hitchDriver('hitch-driver-1', 'Батбаяр', 5, 'цагаан Prius', '1234 УБА', 2, 20, 11) },
  { id: 'hitch-2', destination: demoPlaces.ail100, carLocation: { latitude: 47.931, longitude: 106.86 }, walkMeters: 150, seatsTotal: 3, driver: hitchDriver('hitch-driver-2', 'Төгөлдөр', 5, 'мөнгөлөг Prius', '5521 УНЕ', 1, 20, 6.2) },
  { id: 'hitch-3', destination: demoPlaces.khoroolol, carLocation: { latitude: 47.884, longitude: 106.893 }, walkMeters: 320, seatsTotal: 4, driver: hitchDriver('hitch-driver-3', 'Болд', 4.9, 'саарал Hyundai Sonata', '0817 УАМ', 3, 8, 6.2) },
  { id: 'hitch-4', destination: demoPlaces.zaisan, carLocation: { latitude: 47.946, longitude: 106.88 }, walkMeters: 190, seatsTotal: 4, driver: hitchDriver('hitch-driver-4', 'Сарнай', 4.8, 'хар Toyota Aqua', '7712 УБТ', 2, 35, 8.7) },
  { id: 'hitch-5', destination: demoPlaces.hunnu, carLocation: { latitude: 47.922, longitude: 106.958 }, walkMeters: 410, seatsTotal: 3, driver: hitchDriver('hitch-driver-5', 'Ганаа', 4.7, 'цагаан Prius 20', '3309 УНБ', 1, 12, 12.4) },
  { id: 'hitch-6', destination: demoPlaces.ikhDelguur, carLocation: { latitude: 47.904, longitude: 106.836 }, walkMeters: 260, seatsTotal: 3, driver: hitchDriver('hitch-driver-6', 'Тэмүүлэн', 4.9, 'мөнгөлөг Honda Fit', '9045 УКА', 2, 5, 6.9) },
  { id: 'hitch-7', destination: demoPlaces.bzd, carLocation: { latitude: 47.893, longitude: 106.982 }, walkMeters: 180, seatsTotal: 4, driver: hitchDriver('hitch-driver-7', 'Номин', 5, 'цагаан Toyota Axio', '6620 УББ', 3, 25, 7.6) },
];
