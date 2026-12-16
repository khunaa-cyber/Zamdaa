import { z } from 'zod';

import { demoPlaces, haversineKm } from './demo-places';
import type { GeoPoint, PlaceSuggestion } from './types';
import { ubLandmarks } from './ub-landmarks';

/** One row in the suggestion list, before its coordinates are fetched. */
export type PlacePrediction = {
  placeId: string;
  main: string;
  secondary: string;
  distanceMeters: number | null;
  /** Demo rows already carry their place; Google rows need placeDetails(). */
  place?: PlaceSuggestion;
};

const UB_CENTER: GeoPoint = { latitude: 47.9184, longitude: 106.9177 };

const autocompleteSchema = z.object({
  suggestions: z.array(z.object({
    placePrediction: z.object({
      placeId: z.string(),
      text: z.object({ text: z.string() }),
      structuredFormat: z.object({
        mainText: z.object({ text: z.string() }),
        secondaryText: z.object({ text: z.string() }).optional(),
      }).optional(),
      distanceMeters: z.number().optional(),
    }).optional(),
  })).optional(),
});

const detailsSchema = z.object({
  id: z.string(),
  displayName: z.object({ text: z.string() }).optional(),
  formattedAddress: z.string().optional(),
  location: z.object({ latitude: z.number(), longitude: z.number() }),
});

/**
 * Google bills autocomplete keystrokes and the final details call as one
 * session when they share a token. A new token starts after each selection.
 */
export function newSessionToken(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random % 4) + 8).toString(16);
  });
}

function apiKey(): string {
  return process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? '';
}

async function googleError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
  return body?.error?.message ?? `HTTP ${response.status}`;
}

/** Google Places Autocomplete (New), biased to Mongolia and to where the user is. */
export async function googleAutocomplete(input: string, options: { sessionToken: string; near?: GeoPoint | null; signal?: AbortSignal }): Promise<PlacePrediction[]> {
  const near = options.near ?? UB_CENTER;
  const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    signal: options.signal,
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey() },
    body: JSON.stringify({
      input,
      languageCode: 'mn',
      includedRegionCodes: ['mn'],
      locationBias: { circle: { center: near, radius: 30_000 } },
      origin: near,
      sessionToken: options.sessionToken,
    }),
  });
  if (!response.ok) throw new Error(`Google хайлт ажилласангүй: ${await googleError(response)}`);
  const parsed = autocompleteSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error('Google хайлтын хариу танигдсангүй.');
  return (parsed.data.suggestions ?? []).flatMap(({ placePrediction: p }) => (p ? [{
    placeId: p.placeId,
    main: p.structuredFormat?.mainText.text ?? p.text.text,
    secondary: p.structuredFormat?.secondaryText?.text ?? '',
    distanceMeters: p.distanceMeters ?? null,
  }] : []));
}

/** Coordinates and full address of the place the user picked. */
export async function googlePlaceDetails(placeId: string, sessionToken: string, fallbackName: string): Promise<PlaceSuggestion> {
  const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=mn&sessionToken=${encodeURIComponent(sessionToken)}`;
  const response = await fetch(url, {
    headers: { 'X-Goog-Api-Key': apiKey(), 'X-Goog-FieldMask': 'id,displayName,formattedAddress,location' },
  });
  if (!response.ok) throw new Error(`Газрын мэдээлэл авч чадсангүй: ${await googleError(response)}`);
  const parsed = detailsSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error('Газрын мэдээлэл танигдсангүй.');
  return {
    id: parsed.data.id,
    name: parsed.data.displayName?.text ?? fallbackName,
    address: parsed.data.formattedAddress ?? '',
    location: parsed.data.location,
  };
}

const LATIN_TO_CYRILLIC: readonly [string, string][] = [
  ['ii', 'ы'], ['kh', 'х'], ['ts', 'ц'], ['ch', 'ч'], ['sh', 'ш'], ['ya', 'я'], ['yu', 'ю'], ['yo', 'ё'], ['ye', 'е'],
  ['a', 'а'], ['b', 'б'], ['v', 'в'], ['w', 'в'], ['g', 'г'], ['d', 'д'], ['e', 'э'], ['j', 'ж'], ['z', 'з'],
  ['i', 'и'], ['k', 'к'], ['q', 'к'], ['l', 'л'], ['m', 'м'], ['n', 'н'], ['o', 'о'], ['u', 'у'], ['p', 'п'],
  ['r', 'р'], ['s', 'с'], ['t', 'т'], ['f', 'ф'], ['h', 'х'], ['x', 'х'], ['c', 'ц'], ['y', 'ы'],
];

/** Lower-case, Latin typed as Mongolian Cyrillic, ө/ү folded so "narantuul" finds "Нарантуул". */
export function foldForSearch(text: string): string {
  let value = text.trim().toLocaleLowerCase('mn');
  for (const [latin, cyrillic] of LATIN_TO_CYRILLIC) value = value.split(latin).join(cyrillic);
  return value.replace(/ө/g, 'о').replace(/ү/g, 'у').replace(/ё/g, 'е').replace(/[йы]/g, 'и');
}

const offlinePlaces: readonly PlaceSuggestion[] = [
  ...Object.entries(ubLandmarks).map(([key, place]) => ({ id: `landmark-${key}`, name: place.name, address: 'Улаанбаатар', location: place.location })),
  ...demoPlaces.filter((place) => !Object.values(ubLandmarks).some((landmark) => landmark.name === place.name)),
];

/** Offline suggestions: words that start with the typed text rank above matches inside a word. */
export function offlineAutocomplete(input: string, near?: GeoPoint | null): PlacePrediction[] {
  const query = foldForSearch(input);
  if (!query) return [];
  const scored = offlinePlaces.flatMap((place) => {
    const name = foldForSearch(place.name);
    const words = name.split(/[\s,—-]+/);
    const addressWords = foldForSearch(place.address).split(/[\s,·—-]+/);
    // A district name in the address only counts once the user has typed enough to mean it.
    const score = name.startsWith(query) ? 0
      : words.some((word) => word.startsWith(query)) ? 1
        : query.length >= 2 && name.includes(query) ? 2
          : query.length >= 3 && addressWords.some((word) => word.startsWith(query)) ? 3 : -1;
    return score < 0 ? [] : [{ place, score }];
  });
  return scored
    .map(({ place, score }) => ({ place, score, km: near ? haversineKm(near, place.location) : 0 }))
    .sort((a, b) => a.score - b.score || a.km - b.km)
    .slice(0, 6)
    .map(({ place, km }) => ({ placeId: place.id, main: place.name, secondary: place.address, distanceMeters: near ? Math.round(km * 1000) : null, place }));
}

/** Google when a key is set, otherwise the offline list; a Google failure also falls back. */
export async function autocompletePlaces(input: string, options: { sessionToken: string; near?: GeoPoint | null; signal?: AbortSignal }): Promise<{ predictions: PlacePrediction[]; error: string | null }> {
  if (!input.trim()) return { predictions: [], error: null };
  if (!apiKey()) return { predictions: offlineAutocomplete(input, options.near), error: null };
  try {
    return { predictions: await googleAutocomplete(input.trim(), options), error: null };
  } catch (cause) {
    if (cause instanceof Error && cause.name === 'AbortError') throw cause;
    return { predictions: offlineAutocomplete(input, options.near), error: cause instanceof Error ? cause.message : 'Google хайлт ажилласангүй.' };
  }
}

export async function resolvePrediction(prediction: PlacePrediction, sessionToken: string): Promise<PlaceSuggestion> {
  if (prediction.place) return prediction.place;
  return googlePlaceDetails(prediction.placeId, sessionToken, prediction.main);
}

export function formatDistance(meters: number | null): string {
  if (meters === null) return '';
  return meters < 1000 ? `${Math.round(meters / 10) * 10} м` : `${(meters / 1000).toFixed(meters < 10_000 ? 1 : 0)} км`;
}
