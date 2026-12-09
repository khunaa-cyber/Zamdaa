import { useQuery } from '@tanstack/react-query';

import { computeRoute, hasGoogleMapsApiKey } from './google-maps-service';
import type { PlaceSuggestion } from './types';

export function useGoogleRoute(origin: PlaceSuggestion | null, destination: PlaceSuggestion | null) {
  return useQuery({
    queryKey: ['route', hasGoogleMapsApiKey(), origin?.location, destination?.location],
    queryFn: () => {
      if (!origin || !destination) throw new Error('Байршлуудаа сонгоно уу.');
      // Without a key, computeRoute falls back to the demo estimate so the flow never blocks.
      return computeRoute(origin.location, destination.location);
    },
    enabled: Boolean(origin && destination),
    retry: false,
    staleTime: 5 * 60_000,
  });
}
