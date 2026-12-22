import * as Location from 'expo-location';

import { currentDevicePoint } from './device-location';
import { z } from 'zod';

import { estimateDemoRoute, searchDemoPlaces } from './demo-places';
import { decodeGooglePolyline } from './polyline';
import type { GeoPoint, PlaceSuggestion, RouteDetails } from './types';

const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
const ULAANBAATAR_CENTER: GeoPoint = { latitude: 47.9184, longitude: 106.9177 };

const placesResponseSchema = z.object({
  places: z.array(z.object({
    id: z.string(),
    displayName: z.object({ text: z.string() }),
    formattedAddress: z.string(),
    location: z.object({ latitude: z.number(), longitude: z.number() }),
  })).optional(),
});

const routesResponseSchema = z.object({
  routes: z.array(z.object({
    distanceMeters: z.number().nonnegative(),
    duration: z.string(),
    polyline: z.object({ encodedPolyline: z.string() }),
    description: z.string().optional(),
    routeLabels: z.array(z.string()).optional(),
  })).min(1),
});

export class MapsConfigurationError extends Error {}

function getConfiguredApiKey(): string | undefined {
  const key = GOOGLE_MAPS_API_KEY?.trim();
  return key ? key : undefined;
}

export function hasGoogleMapsApiKey(): boolean {
  return Boolean(getConfiguredApiKey());
}

function getApiKey(): string {
  const key = getConfiguredApiKey();
  if (!key) {
    throw new MapsConfigurationError('Google Maps API түлхүүр тохируулаагүй байна. .env файлд EXPO_PUBLIC_GOOGLE_MAPS_API_KEY утгыг нэмнэ үү.');
  }
  return key;
}

async function readGoogleError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: { message?: string; status?: string };
    };
    return body.error?.message
      ? `${body.error.status ? `${body.error.status}: ` : ''}${body.error.message}`
      : '';
  } catch {
    return '';
  }
}

export async function searchGooglePlaces(query: string, signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  const normalizedQuery = query.trim();
  if (normalizedQuery.length < 2) return [];
  const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': getApiKey(),
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location',
    },
    body: JSON.stringify({
      textQuery: normalizedQuery,
      languageCode: 'mn',
      regionCode: 'MN',
      maxResultCount: 5,
      locationBias: {
        circle: { center: ULAANBAATAR_CENTER, radius: 45_000 },
      },
    }),
  });
  if (!response.ok) {
    const errorDetail = await readGoogleError(response);
    throw new Error(`Google Places хүсэлт амжилтгүй боллоо (${response.status}). ${errorDetail}`);
  }
  const parsed = placesResponseSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error('Google Places хариу танигдсангүй.');
  return (parsed.data.places ?? []).map((place) => ({
    id: place.id,
    name: place.displayName.text,
    address: place.formattedAddress,
    location: place.location,
  }));
}

/**
 * Google Routes between two points. With `alternatives`, up to three ways the
 * driver could take (Google returns them when they are meaningfully different).
 */
export async function computeGoogleRoutes(origin: GeoPoint, destination: GeoPoint, alternatives: boolean): Promise<RouteDetails[]> {
  const response = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': getApiKey(),
      'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.description,routes.routeLabels',
    },
    body: JSON.stringify({
      origin: { location: { latLng: origin } },
      destination: { location: { latLng: destination } },
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_AWARE',
      computeAlternativeRoutes: alternatives,
      languageCode: 'mn',
      units: 'METRIC',
    }),
  });
  if (!response.ok) {
    const errorDetail = await readGoogleError(response);
    throw new Error(`Google Routes хүсэлт амжилтгүй боллоо (${response.status}). ${errorDetail}`);
  }
  const parsed = routesResponseSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error('Google Routes хариу танигдсангүй.');
  return parsed.data.routes.map((route) => {
    const durationSeconds = Number.parseInt(route.duration.replace('s', ''), 10);
    if (!Number.isFinite(durationSeconds)) throw new Error('Маршрутын хугацаа буруу байна.');
    return {
      distanceMeters: route.distanceMeters,
      distanceKm: route.distanceMeters / 1_000,
      durationSeconds,
      durationMinutes: Math.max(1, Math.ceil(durationSeconds / 60)),
      encodedPolyline: route.polyline.encodedPolyline,
      coordinates: decodeGooglePolyline(route.polyline.encodedPolyline),
      description: route.description,
      labels: route.routeLabels,
    };
  });
}

export async function computeGoogleRoute(origin: GeoPoint, destination: GeoPoint): Promise<RouteDetails> {
  const [route] = await computeGoogleRoutes(origin, destination, false);
  return route;
}

export async function getCurrentPoint(): Promise<GeoPoint> {
  return currentDevicePoint();
}

export async function getCurrentPlace(): Promise<PlaceSuggestion> {
  const location = await getCurrentPoint();
  // The address is optional: reverse geocoding is unavailable on web.
  const addresses = await Location.reverseGeocodeAsync(location).catch(() => []);
  const address = addresses[0];
  const label = [address?.district, address?.street, address?.name].filter(Boolean).join(', ');
  return { id: 'current-location', name: 'Одоогийн байршил', address: label || 'Таны одоогийн байршил', location };
}

/** Uses Google Places when a key is configured, otherwise the synthetic demo places. */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  if (!hasGoogleMapsApiKey()) return searchDemoPlaces(query);
  return searchGooglePlaces(query, signal);
}

/** The ways a driver could go, best first; offline there is only the estimate. */
export async function computeRouteOptions(origin: GeoPoint, destination: GeoPoint): Promise<RouteDetails[]> {
  if (!hasGoogleMapsApiKey()) return [estimateDemoRoute(origin, destination)];
  return computeGoogleRoutes(origin, destination, true);
}

/** Uses Google Routes when a key is configured, otherwise an offline estimate. */
export async function computeRoute(origin: GeoPoint, destination: GeoPoint): Promise<RouteDetails> {
  if (!hasGoogleMapsApiKey()) return estimateDemoRoute(origin, destination);
  return computeGoogleRoute(origin, destination);
}
