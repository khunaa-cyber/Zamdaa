import { useEffect, useState } from 'react';

import { useDemoStore } from '@/features/demo/store';

import { listenForReminderTaps } from './route-reminders';
import type { SavedRoute } from './saved-routes';
import { useSavedRoutesStore } from './saved-routes-store';

/** Fills the home screen's trip with a saved route; the passenger then searches as usual. */
export function useOpenSavedRoute(): (route: SavedRoute) => void {
  const setPickupPlace = useDemoStore((state) => state.setPickupPlace);
  const setDestinationPlace = useDemoStore((state) => state.setDestinationPlace);
  return (route) => {
    setPickupPlace(route.pickup);
    setDestinationPlace(route.destination);
  };
}

/** A tapped reminder opens its route on the home screen. */
export function useReminderTaps(open: (route: SavedRoute) => void): void {
  useEffect(
    () =>
      listenForReminderTaps((savedRouteId) => {
        const route = useSavedRoutesStore.getState().routes.find((item) => item.id === savedRouteId);
        if (route) open(route);
      }),
    // `open` only writes to the store; listening once is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
}

/** The current time, refreshed every `everyMs` (for "leaving in 12 min"). */
export function useNow(everyMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
