import type { GeoPoint, PlaceSuggestion, RouteDetails } from './types';
import { ubLandmarks } from './ub-landmarks';

/**
 * Synthetic Ulaanbaatar places so the passenger flow works without a Google Maps
 * key (Expo Go demo). Coordinates are approximate and for demonstration only.
 */
export const demoPlaces: readonly PlaceSuggestion[] = [
  { id: 'demo-3rd-district', name: '3-р хороолол, 14-р байр', address: 'Баянгол дүүрэг · демо байршил', location: { latitude: 47.9178, longitude: 106.8735 } },
  { id: 'demo-bayankhoshuu', name: 'Баянхошуу, эцсийн буудал', address: 'Сонгинохайрхан дүүрэг · гэр хороолол · демо', location: { latitude: 47.9520, longitude: 106.8470 } },
  { id: 'demo-tolgoit', name: 'Толгойт', address: 'Сонгинохайрхан дүүрэг · гэр хороолол · демо', location: { latitude: 47.9065, longitude: 106.8050 } },
  { id: 'demo-dambadarjaa', name: 'Дамбадаржаа', address: 'Сүхбаатар дүүрэг · гэр хороолол · демо', location: { latitude: 47.9700, longitude: 106.9420 } },
  { id: 'demo-num', name: 'МУИС, 2-р байр', address: 'Сүхбаатар дүүрэг · демо байршил', location: { latitude: 47.9228, longitude: 106.9214 } },
  { id: 'demo-square', name: 'Сүхбаатарын талбай', address: 'Сүхбаатар дүүрэг · демо байршил', location: { latitude: 47.9189, longitude: 106.9177 } },
  { id: 'demo-shangrila', name: 'Шангри-Ла төв', address: 'Сүхбаатар дүүрэг · демо байршил', location: ubLandmarks.shangriLa.location },
  { id: 'demo-state-store', name: ubLandmarks.stateDepartmentStore.name, address: 'Чингэлтэй дүүрэг', location: ubLandmarks.stateDepartmentStore.location },
  { id: 'demo-ub-store', name: ubLandmarks.ubDepartmentStore.name, address: 'Сүхбаатар дүүрэг', location: ubLandmarks.ubDepartmentStore.location },
  { id: 'demo-zaisan', name: 'Зайсан', address: 'Хан-Уул дүүрэг · демо байршил', location: { latitude: 47.8795, longitude: 106.915 } },
  { id: 'demo-34-district', name: '3, 4-р хороолол', address: 'Баянгол дүүрэг · демо байршил', location: { latitude: 47.923, longitude: 106.872 } },
  { id: 'demo-bayanzurkh', name: 'Баянзүрх товчоо', address: 'Баянзүрх дүүрэг · демо байршил', location: { latitude: 47.918, longitude: 106.975 } },
  { id: 'demo-hospital-1', name: ubLandmarks.firstCentralHospital.name, address: 'Сүхбаатар дүүрэг', location: ubLandmarks.firstCentralHospital.location },
  { id: 'demo-cancer-center', name: ubLandmarks.cancerCenter.name, address: 'Баянзүрх дүүрэг', location: ubLandmarks.cancerCenter.location },
  { id: 'demo-erdene', name: 'Эрдэнэ хотхон', address: 'Хан-Уул дүүрэг · демо байршил', location: { latitude: 47.8925, longitude: 106.9035 } },
];

export const ROAD_FACTOR = 1.3; // straight line → typical street distance
const AVERAGE_SPEED_KMH = 22; // Ulaanbaatar peak-hour average (assumption)

export function searchDemoPlaces(query: string): PlaceSuggestion[] {
  const normalized = query.trim().toLocaleLowerCase('mn');
  if (!normalized) return [...demoPlaces];
  return demoPlaces.filter((place) =>
    place.name.toLocaleLowerCase('mn').includes(normalized) || place.address.toLocaleLowerCase('mn').includes(normalized));
}

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Offline route estimate used when no Google Routes key is configured. */
export function estimateDemoRoute(origin: GeoPoint, destination: GeoPoint): RouteDetails {
  const distanceKm = Math.max(0.5, Math.round(haversineKm(origin, destination) * ROAD_FACTOR * 10) / 10);
  const durationSeconds = Math.round((distanceKm / AVERAGE_SPEED_KMH) * 3600);
  return {
    distanceMeters: Math.round(distanceKm * 1000),
    distanceKm,
    durationSeconds,
    durationMinutes: Math.max(1, Math.ceil(durationSeconds / 60)),
    encodedPolyline: '',
    coordinates: [origin, destination],
  };
}
