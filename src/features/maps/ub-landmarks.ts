import type { GeoPoint } from './types';

/**
 * Real Ulaanbaatar landmarks with published coordinates (Wikipedia infoboxes,
 * checked 2026-12-09). Demo stops use these so a label always matches the pin
 * the map draws for it — never invent a coordinate for a named place.
 */
export const ubLandmarks = {
  shangriLa: { name: 'Шангри-Ла төв', location: { latitude: 47.91308, longitude: 106.92108 } },
  stateDepartmentStore: { name: 'Улсын их дэлгүүр', location: { latitude: 47.91703, longitude: 106.90625 } },
  ubDepartmentStore: { name: 'Улаанбаатар их дэлгүүр', location: { latitude: 47.915, longitude: 106.9016 } },
  sukhbaatarSquare: { name: 'Сүхбаатарын талбай', location: { latitude: 47.9189, longitude: 106.9177 } },
  firstCentralHospital: { name: 'Улсын 1-р төв эмнэлэг', location: { latitude: 47.916389, longitude: 106.924472 } },
  cancerCenter: { name: 'Хавдар судлалын төв', location: { latitude: 47.913917, longitude: 106.9415 } },
  powerPlant3: { name: 'ДЦС-3', location: { latitude: 47.896056, longitude: 106.864083 } },
} as const satisfies Record<string, { name: string; location: GeoPoint }>;

export type UbLandmarkKey = keyof typeof ubLandmarks;
