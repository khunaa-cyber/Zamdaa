import { useQuery } from '@tanstack/react-query';

import { computeGoogleRoute, hasGoogleMapsApiKey } from './google-maps-service';
import type { PlaceSuggestion } from './types';

export function useGoogleRoute(origin: PlaceSuggestion | null, destination: PlaceSuggestion | null) {
  return useQuery({
    queryKey: ['google-route', origin?.location, destination?.location],
    queryFn: () => {
      if (!origin || !destination) throw new Error('Байршлуудаа сонгоно уу.');
      return computeGoogleRoute(origin.location, destination.location);
    },
    enabled: Boolean(origin && destination && hasGoogleMapsApiKey()),
    retry: false,
    staleTime: 5 * 60_000,
  });
}
