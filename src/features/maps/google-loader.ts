import { setOptions } from '@googlemaps/js-api-loader';

export const GOOGLE_MAPS_WEB_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? '';
// Literal on purpose: Map.DEMO_MAP_ID is typed but undefined at runtime, and advanced markers need a map ID.
export const GOOGLE_MAPS_MAP_ID = process.env.EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID?.trim() || 'DEMO_MAP_ID';

let configured = false;

/** Configures the Maps JavaScript API loader once for every web map in the app. */
export function configureGoogleMaps(): boolean {
  if (!GOOGLE_MAPS_WEB_KEY) return false;
  if (!configured) {
    setOptions({ key: GOOGLE_MAPS_WEB_KEY, v: 'weekly', language: 'mn', region: 'MN' });
    configured = true;
  }
  return true;
}
