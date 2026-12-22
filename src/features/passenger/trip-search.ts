import { calculateDemoFare } from '@/features/demo/selectors';
import { ROAD_FACTOR } from '@/features/maps/demo-places';
import type { PlacePrediction } from '@/features/maps/place-autocomplete';
import type { PlaceSuggestion } from '@/features/maps/types';

export type TripField = 'pickup' | 'destination';

/** Text being typed into one of the two fields, before a place is confirmed. */
export type TripDraft = { field: TripField; text: string };

/** Google bills a details call per previewed place, so very short texts only get the list. */
const MIN_PREVIEW_LETTERS = 3;

/**
 * Approximate fare for a suggestion whose route is not known yet, from its
 * straight-line distance to the other end of the trip.
 */
export function roughFare(distanceMeters: number | null): number | null {
  if (distanceMeters === null) return null;
  return calculateDemoFare((distanceMeters / 1000) * ROAD_FACTOR).farePerPassenger;
}

/** The suggestion to look up and draw while the passenger is still typing: the best match. */
export function predictionToPreview(draft: TripDraft | null, predictions: readonly PlacePrediction[]): PlacePrediction | null {
  const best = predictions[0];
  if (!draft || !best) return null;
  return best.place || draft.text.trim().length >= MIN_PREVIEW_LETTERS ? best : null;
}

/**
 * The trip shown on the map and priced: the confirmed places, with the field
 * being typed replaced by its previewed place (null until there is one).
 */
export function previewTrip(
  confirmed: Record<TripField, PlaceSuggestion | null>,
  draft: TripDraft | null,
  previewPlace: PlaceSuggestion | null,
): Record<TripField, PlaceSuggestion | null> {
  if (!draft || !draft.text.trim()) return confirmed;
  return { ...confirmed, [draft.field]: previewPlace };
}
