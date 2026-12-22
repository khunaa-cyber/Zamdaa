import { describe, expect, it } from 'vitest';

import { calculateDemoFare } from '@/features/demo/selectors';
import { offlineAutocomplete } from '@/features/maps/place-autocomplete';
import { demoPlaces } from '../fixtures';
import { predictionToPreview, previewTrip, roughFare } from '../trip-search';

const google = { placeId: 'g1', main: 'Зайсан', secondary: 'Улаанбаатар', distanceMeters: 4000 };
const confirmed = { pickup: demoPlaces.muis, destination: demoPlaces.zaisan };

describe('trip search preview', () => {
  it('prices a suggestion by its road distance to the other end of the trip', () => {
    expect(roughFare(null)).toBeNull();
    expect(roughFare(4000)).toBe(calculateDemoFare(5.2).farePerPassenger);
    expect(roughFare(0)).toBe(0);
  });

  it('previews the best match, but looks a Google place up only from three letters', () => {
    expect(predictionToPreview({ field: 'destination', text: 'За' }, [google])).toBeNull();
    expect(predictionToPreview({ field: 'destination', text: 'Зай' }, [google])).toBe(google);
    const offline = offlineAutocomplete('ш');
    expect(predictionToPreview({ field: 'destination', text: 'ш' }, offline)).toBe(offline[0]);
    expect(predictionToPreview(null, [google])).toBeNull();
  });

  it('replaces only the field being typed, and never keeps the old place under new text', () => {
    expect(previewTrip(confirmed, { field: 'destination', text: 'Ярм' }, demoPlaces.yarmag)).toEqual({ pickup: demoPlaces.muis, destination: demoPlaces.yarmag });
    expect(previewTrip(confirmed, { field: 'destination', text: 'ццц' }, null).destination).toBeNull();
    expect(previewTrip(confirmed, null, null)).toEqual(confirmed);
    expect(previewTrip(confirmed, { field: 'pickup', text: ' ' }, null)).toEqual(confirmed);
  });
});
