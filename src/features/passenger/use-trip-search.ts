import { useEffect, useRef, useState } from 'react';

import { useDemoStore } from '@/features/demo/store';
import { useDeviceLocationStore } from '@/features/maps/device-location';
import { autocompletePlaces, newSessionToken, resolvePrediction, type PlacePrediction } from '@/features/maps/place-autocomplete';
import type { PlaceSuggestion } from '@/features/maps/types';
import { useGoogleRoute } from '@/features/maps/use-google-route';
import { predictionToPreview, previewTrip, type TripDraft, type TripField } from './trip-search';

const SUGGEST_DELAY_MS = 220;
/** Longer than the suggestion delay: a preview costs a place lookup and a route. */
const PREVIEW_DELAY_MS = 500;

/**
 * Pickup and destination typed on one screen. The best match for the text is
 * looked up after a short pause, so its route and fare show before anything is tapped.
 */
export function useTripSearch() {
  const pickupPlace = useDemoStore((state) => state.pickupPlace);
  const destinationPlace = useDemoStore((state) => state.destinationPlace);
  const setPickupPlace = useDemoStore((state) => state.setPickupPlace);
  const setDestinationPlace = useDemoStore((state) => state.setDestinationPlace);
  const devicePoint = useDeviceLocationStore((state) => state.point);

  const [activeField, setActiveField] = useState<TripField>('destination');
  const [draft, setDraft] = useState<TripDraft | null>(null);
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [resolved, setResolved] = useState<Record<string, PlaceSuggestion>>({});
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const session = useRef(newSessionToken());

  const draftText = draft?.text.trim() ?? '';
  const otherEnd = (activeField === 'destination' ? pickupPlace : destinationPlace)?.location ?? null;
  // Distances are measured from the other end of the trip, so each suggestion can show a fare.
  const near = otherEnd ?? devicePoint;
  const nearRef = useRef(near);
  useEffect(() => {
    nearRef.current = near;
  }, [near]);

  useEffect(() => {
    if (!draftText) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      autocompletePlaces(draftText, { sessionToken: session.current, near: nearRef.current, signal: controller.signal })
        .then((result) => {
          if (controller.signal.aborted) return;
          setPredictions(result.predictions);
          setError(result.error ?? (result.predictions.length === 0 ? 'Тохирох газар олдсонгүй. Өөрөөр бичих эсвэл газрын зураг дээр дарна уу.' : null));
          setSearching(false);
        })
        .catch((cause: unknown) => {
          if (controller.signal.aborted) return;
          setError(cause instanceof Error ? cause.message : 'Байршил хайж чадсангүй.');
          setSearching(false);
        });
    }, SUGGEST_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeField, draftText]);

  const candidate = predictionToPreview(draft, predictions);
  const previewPlace = candidate ? candidate.place ?? resolved[candidate.placeId] ?? null : null;
  const pending = candidate && !previewPlace ? candidate : null;

  async function resolve(prediction: PlacePrediction): Promise<PlaceSuggestion> {
    const known = prediction.place ?? resolved[prediction.placeId];
    if (known) return known;
    const token = session.current;
    // The details call closes Google's billing session; typing on starts another.
    session.current = newSessionToken();
    const place = await resolvePrediction(prediction, token);
    setResolved((places) => ({ ...places, [prediction.placeId]: place }));
    return place;
  }

  useEffect(() => {
    if (!pending) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      resolve(pending).catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Газрын мэдээлэл авч чадсангүй.');
      });
    }, PREVIEW_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // Every keystroke restarts the pause, even when the best match stays the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending?.placeId, draftText]);

  const trip = previewTrip({ pickup: pickupPlace, destination: destinationPlace }, draft, previewPlace);
  const route = useGoogleRoute(trip.pickup, trip.destination);

  function endDraft() {
    setDraft(null);
    setPredictions([]);
    setSearching(false);
    setError(null);
  }

  function confirm(field: TripField, place: PlaceSuggestion) {
    if (field === 'pickup') setPickupPlace(place);
    else setDestinationPlace(place);
    endDraft();
  }

  /** Keeps the place that is on the map when the passenger moves on without tapping it. */
  function confirmPreview() {
    if (draft && previewPlace) confirm(draft.field, previewPlace);
    else if (draft) endDraft();
  }

  function focus(field: TripField) {
    if (draft && draft.field !== field) confirmPreview();
    setActiveField(field);
  }

  function type(field: TripField, text: string) {
    setActiveField(field);
    setDraft({ field, text });
    if (!text.trim()) {
      setPredictions([]);
      setSearching(false);
      setError(null);
    }
  }

  function clear(field: TripField) {
    if (field === 'destination') setDestinationPlace(null);
    endDraft();
    setActiveField(field);
    // The pickup falls back to a confirmed place, so an empty draft leaves room to type.
    if (field === 'pickup') setDraft({ field, text: '' });
  }

  async function choose(prediction: PlacePrediction) {
    const field = activeField;
    setSearching(true);
    try {
      confirm(field, await resolve(prediction));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Газрын мэдээлэл авч чадсангүй.');
      setSearching(false);
    }
  }

  function swap() {
    if (!trip.pickup || !trip.destination) return;
    setPickupPlace(trip.destination);
    setDestinationPlace(trip.pickup);
    endDraft();
  }

  return {
    activeField,
    draft,
    trip,
    route,
    predictions: draftText ? predictions : [],
    previewId: previewPlace ? candidate?.placeId ?? null : null,
    /** Suggestions carry a distance to the other end of the trip, not just to the phone. */
    canPriceSuggestions: otherEnd !== null,
    searching: searching || pending !== null,
    error,
    focus,
    type,
    clear,
    choose,
    confirm,
    confirmPreview,
    swap,
  };
}

export type TripSearch = ReturnType<typeof useTripSearch>;
