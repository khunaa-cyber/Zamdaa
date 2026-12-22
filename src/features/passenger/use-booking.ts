import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuthStore } from '@/features/auth/store';
import { ENDED_VISIBLE_MS } from './booking-status';
import { fetchActiveBooking, fetchBooking, fetchHomeBooking, isStale, type PassengerBooking } from '@/features/database/booking-repository';
import { expireStaleRequests, subscribeToBookings } from '@/features/database/realtime';

/** Fallback when Realtime is not connected; changes normally arrive at once. */
const POLL_MS = 10_000;
const ENDED: readonly PassengerBooking['status'][] = ['COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED'];

export function isBookingEnded(status: PassengerBooking['status']): boolean {
  return ENDED.includes(status);
}

export function useUserId(): string | null {
  return useAuthStore((state) => (state.status === 'signedIn' ? state.session?.user.id ?? null : null));
}

/** Follows one booking until it ends; the driver's answer arrives through Realtime. */
export function useBooking(id: string) {
  const queryClient = useQueryClient();
  const queryKey = ['booking', id] as const;
  useEffect(
    () => subscribeToBookings(() => {
      void queryClient.invalidateQueries({ queryKey: ['booking', id] });
      void queryClient.invalidateQueries({ queryKey: ['active-booking'] });
    }, `id=eq.${id}`),
    [id, queryClient],
  );
  return useQuery({
    queryKey,
    queryFn: async () => {
      let next = await fetchBooking(id);
      // Nobody answered or finished in time: let the server close it, then show that.
      if (isStale(next)) {
        await expireStaleRequests().catch(() => undefined);
        next = await fetchBooking(id);
      }
      // A closed route is hidden from passengers: keep the driver details already loaded.
      return next.route ? next : { ...next, route: queryClient.getQueryData<PassengerBooking>(queryKey)?.route ?? null };
    },
    staleTime: 0,
    refetchInterval: ({ state }) => (state.data && isBookingEnded(state.data.status) ? false : POLL_MS),
  });
}

/** The booking the home screen shows: unfinished, or one that just ended. */
export function useHomeBooking() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['active-booking', 'home', userId],
    queryFn: () => fetchHomeBooking(userId as string, ENDED_VISIBLE_MS),
    enabled: userId !== null,
    staleTime: 0,
    refetchInterval: 10_000,
  });
}

export function useActiveBooking() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['active-booking', userId],
    queryFn: () => fetchActiveBooking(userId as string),
    enabled: userId !== null,
    staleTime: 0,
    refetchInterval: 10_000,
  });
}
