import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchFinishedBookings } from '@/features/database/booking-repository';
import { supabaseDriverRemote } from '@/features/database/driver-repository';
import { quoteTrip } from '@/features/demo/selectors';
import type { HistoryEntry } from '@/features/driver/fixtures';
import { placeLabel, toHistory } from '@/features/driver/remote-mapping';
import { useDriverStore } from '@/features/driver/store';
import { bookingDriver } from '@/features/passenger/live';
import { useUserId } from '@/features/passenger/use-booking';
import { demoTripHistory } from './fixtures';
import type { TripRecord } from './types';

async function fetchTrips(userId: string): Promise<TripRecord[]> {
  const [bookings, driver] = await Promise.all([fetchFinishedBookings(userId), supabaseDriverRemote.fetchSnapshot(userId)]);
  const asPassenger = bookings.map((booking): TripRecord => {
    const quote = quoteTrip(bookingDriver(booking));
    const completed = booking.status === 'COMPLETED';
    return {
      id: booking.id,
      role: 'passenger',
      from: placeLabel(booking.pickup),
      to: placeLabel(booking.dropoff),
      fromPoint: booking.pickup,
      toPoint: booking.dropoff,
      // A finished ride is dated when it ended, a cancelled one when it was requested.
      dateIso: completed ? booking.updatedAt : booking.createdAt,
      amountMnt: booking.finalPriceMnt ?? quote.farePerPassenger,
      estimated: booking.finalPriceMnt === null,
      taxiBenchmarkMnt: quote.taxiMnt,
      co2SavedKg: 0,
      seats: 1,
      counterpartName: booking.route?.driverName ?? '',
      status: completed ? 'completed' : 'cancelled',
    };
  });
  const routes = new Map(driver.routes.map((route) => [route.id, route]));
  // One row per run of a route: a recurring route shows every day it was driven.
  const asDriver = toHistory(driver.routes, driver.bookings).flatMap((entry): TripRecord[] => {
    const route = entry.routeId ? routes.get(entry.routeId) : undefined;
    if (!route || !entry.dateIso) return [];
    return [{
      id: entry.id,
      role: 'driver',
      from: placeLabel(route.origin),
      to: placeLabel(route.destination),
      fromPoint: route.origin,
      toPoint: route.destination,
      dateIso: entry.dateIso,
      amountMnt: entry.earningsMnt,
      estimated: entry.settled === false,
      taxiBenchmarkMnt: 0,
      co2SavedKg: 0,
      seats: entry.passengers,
      counterpartName: `${entry.passengers} зорчигч`,
      status: 'completed',
    }];
  });
  return [...asPassenger, ...asDriver].sort((a, b) => Date.parse(b.dateIso) - Date.parse(a.dateIso));
}

/** A trip the guest finished as the demo driver, shaped like any other history row. */
export function driverTripRecord(entry: HistoryEntry & { dateIso: string }): TripRecord {
  const route = entry.label.replace(/^\d{1,2}:\d{2}\s+/, '');
  const [from, to = ''] = route.split(' → ');
  return {
    id: entry.id,
    role: 'driver',
    from,
    to,
    dateIso: entry.dateIso,
    amountMnt: entry.earningsMnt,
    taxiBenchmarkMnt: 0,
    co2SavedKg: entry.co2Kg ?? 0,
    seats: entry.passengers,
    counterpartName: `${entry.passengers} зорчигч`,
    status: 'completed',
  };
}

/** Signed-in users see their own trips; guests see the demo history plus the trips they just drove. */
export function useTripHistory(): { trips: readonly TripRecord[]; isLoading: boolean; errorMessage: string | null; retry: () => void } {
  const userId = useUserId();
  const query = useQuery({ queryKey: ['trip-history', userId], queryFn: () => fetchTrips(userId as string), enabled: userId !== null, staleTime: 0 });
  const driverHistory = useDriverStore((state) => state.history);
  const guestTrips = useMemo(() => {
    const driven = driverHistory.filter((entry): entry is HistoryEntry & { dateIso: string } => Boolean(entry.dateIso)).map(driverTripRecord);
    return [...driven, ...demoTripHistory].sort((a, b) => Date.parse(b.dateIso) - Date.parse(a.dateIso));
  }, [driverHistory]);
  return {
    trips: userId ? query.data ?? [] : guestTrips,
    isLoading: userId !== null && query.isPending,
    errorMessage: query.error?.message ?? null,
    retry: () => { void query.refetch(); },
  };
}
