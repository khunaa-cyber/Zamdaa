import { useQuery } from '@tanstack/react-query';

import { computeRoute, computeRouteOptions, hasGoogleMapsApiKey } from './google-maps-service';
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

/** Every way Google suggests between the two places (one offline), for the driver to choose. */
export function useRouteOptions(origin: PlaceSuggestion | null, destination: PlaceSuggestion | null) {
  return useQuery({
    queryKey: ['route-options', hasGoogleMapsApiKey(), origin?.location, destination?.location],
    queryFn: () => {
      if (!origin || !destination) throw new Error('Байршлуудаа сонгоно уу.');
      return computeRouteOptions(origin.location, destination.location);
    },
    enabled: Boolean(origin && destination),
    retry: false,
    staleTime: 5 * 60_000,
  });
}
