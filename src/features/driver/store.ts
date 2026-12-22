import { create } from 'zustand';

import type { DriverSnapshot } from '@/features/database/driver-repository';
import type { GeoPoint } from '@/features/maps/types';

import {
  baseWeekHistory, defaultDocuments, defaultPreferences, defaultRoutes, requestTemplates,
  type DriverDocument, type DriverPreferences, type HistoryEntry, type RecurringRoute, type RequestTemplate,
} from './fixtures';
import { toHistory, toLocalRoute, toLocalStatus, toRequestTemplate } from './remote-mapping';
import { buildStops, clockAfter, MAX_PIN_ATTEMPTS, REQUEST_TTL_SECONDS, summarizeTrip, todaysRoutes, visibleRequests, weekdayOf, type TripStop } from './logic';

export type RequestStatus = 'pending' | 'accepted' | 'declined' | 'expired' | 'in_trip' | 'done';
export type DriverRequest = RequestTemplate & { status: RequestStatus; expiresAt: number; routeId: string };
/** `plannedPath`: the road path through the riders' stops, once the app has planned it. */
export type ActiveTrip = { routeId: string; startedAt: number; stops: TripStop[]; plannedPath?: GeoPoint[] };
/** `message` is set when the code could not be checked at all (no connection, ride cancelled). */
export type PinResult = { ok: boolean; attemptsLeft: number; message?: string };
export type QuickOffer = { routeId: string; destination: string; destinationGeo?: GeoPoint; waitMinutes: number; seats: number; createdAt: number; expiresAt: number };
export type OfferInput = { destination: string; destinationGeo?: GeoPoint; waitMinutes: number; seats: number; maxDetourKm?: number; routeId?: string; routeKm?: number };
export type DataSource = 'demo' | 'supabase';

type DriverState = {
  source: DataSource;
  driverId: string | null;
  syncing: boolean;
  syncError: string | null;
  lastSyncedAt: number | null;
  online: boolean;
  routes: RecurringRoute[];
  preferences: DriverPreferences;
  requests: DriverRequest[];
  trip: ActiveTrip | null;
  offer: QuickOffer | null;
  history: HistoryEntry[];
  ratings: Record<string, number>;
  documents: DriverDocument[];
  setOnline: (online: boolean, now?: number) => void;
  refreshRequests: (now?: number) => void;
  acceptRequest: (id: string) => boolean;
  acceptMany: (ids: readonly string[]) => number;
  publishOffer: (input: OfferInput, now?: number) => QuickOffer;
  cancelOffer: () => void;
  declineRequest: (id: string) => void;
  expireRequests: (now?: number) => void;
  saveRoute: (route: RecurringRoute) => void;
  toggleRoute: (id: string) => void;
  setPreferences: (preferences: Partial<DriverPreferences>) => void;
  startTrip: (now?: number) => boolean;
  arriveAtStop: (stopId: string, now?: number) => void;
  /** Demo mode only: with Supabase the server checks the code. */
  verifyPickupPin: (stopId: string, pin: string, now?: number) => PinResult;
  /** Records a checked code on the stop, whoever checked it. */
  applyPinResult: (stopId: string, result: PinResult, now?: number) => void;
  /** Serves the stops in this order (stop ids; others keep their place at the end) and keeps the planned path. */
  applyPlan: (stopIds: readonly string[], plannedPath?: readonly GeoPoint[]) => void;
  markNoShow: (stopId: string) => void;
  completeDropoff: (stopId: string) => void;
  finishTrip: (now?: number) => HistoryEntry | null;
  ratePassenger: (requestId: string, stars: number) => void;
  /** Switches to the signed-in driver's Supabase data (clears demo data). */
  connectRemote: (driverId: string) => void;
  hydrate: (snapshot: DriverSnapshot, now?: number) => void;
  setSync: (patch: { syncing?: boolean; syncError?: string | null }) => void;
  reset: () => void;
};

const STALE_OFFER_MS = 12 * 3600_000;

const initial = () => ({
  source: 'demo' as DataSource,
  driverId: null as string | null,
  syncing: false,
  syncError: null as string | null,
  lastSyncedAt: null as number | null,
  online: false,
  routes: defaultRoutes.map((route) => ({ ...route })),
  preferences: { ...defaultPreferences },
  requests: [] as DriverRequest[],
  trip: null as ActiveTrip | null,
  offer: null as QuickOffer | null,
  history: baseWeekHistory.map((entry) => ({ ...entry })),
  ratings: {} as Record<string, number>,
  documents: defaultDocuments.map((document) => ({ ...document })),
});

function activeRouteId(routes: readonly RecurringRoute[], now: number, offer: QuickOffer | null): string | null {
  if (offer) return offer.routeId;
  const recurring = routes.filter((route) => !route.oneOff);
  return todaysRoutes(recurring, new Date(now)).next?.id ?? recurring.find((route) => route.active)?.id ?? null;
}

/** Demo: going online "receives" synthetic requests that match the preferences. */
function seedRequests(state: Pick<DriverState, 'routes' | 'preferences' | 'requests' | 'offer'> & { source?: DataSource }, now: number): DriverRequest[] {
  // Real passengers create requests in Supabase; only demo mode invents them.
  if (state.source === 'supabase') return state.requests;
  const routeId = activeRouteId(state.routes, now, state.offer);
  if (!routeId) return state.requests;
  const existing = new Set(state.requests.filter((request) => request.status !== 'expired' && request.status !== 'declined').map((request) => request.id));
  const fresh = visibleRequests(requestTemplates, state.preferences)
    .filter((template) => !existing.has(template.id))
    .map((template, index) => ({ ...template, routeId, status: 'pending' as const, expiresAt: now + (REQUEST_TTL_SECONDS + index * 20) * 1000 }));
  return [...state.requests.filter((request) => existing.has(request.id)), ...fresh];
}

export const useDriverStore = create<DriverState>((set, get) => ({
  ...initial(),

  setOnline: (online, now = Date.now()) =>
    set((state) => ({
      online,
      // Going offline withdraws unanswered requests; accepted passengers stay.
      requests: online ? seedRequests(state, now) : state.requests.filter((request) => request.status !== 'pending'),
    })),

  refreshRequests: (now = Date.now()) => set((state) => (state.online ? { requests: seedRequests(state, now) } : {})),

  acceptRequest: (id) => {
    const state = get();
    const request = state.requests.find((item) => item.id === id);
    const route = state.routes.find((item) => item.id === request?.routeId);
    if (!request || !route || request.status !== 'pending' || request.expiresAt < Date.now()) return false;
    const accepted = state.requests.filter((item) => item.routeId === route.id && item.status === 'accepted').length;
    if (accepted >= route.seats) return false;
    set({ requests: state.requests.map((item) => (item.id === id ? { ...item, status: 'accepted' } : item)) });
    return true;
  },

  acceptMany: (ids) => ids.reduce((count, id) => (get().acceptRequest(id) ? count + 1 : count), 0),

  publishOffer: (input, now = Date.now()) => {
    const routeId = input.routeId ?? `offer-${now}`;
    const route: RecurringRoute = {
      id: routeId,
      from: 'Одоогийн байршил',
      to: input.destination.trim(),
      departureTime: clockAfter(new Date(now), input.waitMinutes),
      days: [weekdayOf(new Date(now))],
      routeKm: input.routeKm ?? 12,
      seats: input.seats,
      availableSeats: input.seats,
      maxDetourKm: input.maxDetourKm ?? 0,
      active: true,
      oneOff: true,
      toGeo: input.destinationGeo,
    };
    const offer: QuickOffer = { routeId, destination: route.to, destinationGeo: input.destinationGeo, waitMinutes: input.waitMinutes, seats: input.seats, createdAt: now, expiresAt: now + input.waitMinutes * 60_000 };
    set((state) => {
      // A new offer replaces the previous one; unanswered requests are re-sent for the new route.
      const kept = state.requests.filter((request) => request.status !== 'pending' && request.status !== 'accepted');
      const routes = [...state.routes.filter((item) => !item.oneOff), route];
      return { routes, offer, online: true, requests: seedRequests({ routes, preferences: state.preferences, offer, requests: kept, source: state.source }, now) };
    });
    return offer;
  },

  cancelOffer: () =>
    set((state) => (state.trip ? {} : {
      offer: null,
      routes: state.routes.filter((route) => !route.oneOff),
      requests: state.requests.map((request) => (request.status === 'accepted' ? { ...request, status: 'declined' } : request.status === 'pending' ? { ...request, status: 'expired' } : request)),
    })),

  declineRequest: (id) => set((state) => ({ requests: state.requests.map((item) => (item.id === id ? { ...item, status: 'declined' } : item)) })),

  expireRequests: (now = Date.now()) =>
    set((state) => ({ requests: state.requests.map((item) => (item.status === 'pending' && item.expiresAt <= now ? { ...item, status: 'expired' } : item)) })),

  saveRoute: (route) =>
    set((state) => ({
      routes: state.routes.some((item) => item.id === route.id)
        ? state.routes.map((item) => (item.id === route.id ? route : item))
        : [...state.routes, route],
    })),

  toggleRoute: (id) => set((state) => ({ routes: state.routes.map((route) => (route.id === id ? { ...route, active: !route.active } : route)) })),

  setPreferences: (preferences) =>
    set((state) => {
      const next = { ...state.preferences, ...preferences };
      // Requests that no longer match the preferences disappear from the inbox.
      const allowed = new Set(visibleRequests(state.requests, next).map((request) => request.id));
      return { preferences: next, requests: state.requests.filter((request) => request.status !== 'pending' || allowed.has(request.id)) };
    }),

  startTrip: (now = Date.now()) => {
    const state = get();
    const accepted = state.requests.filter((request) => request.status === 'accepted');
    if (state.trip || accepted.length === 0) return false;
    set({
      trip: { routeId: accepted[0].routeId, startedAt: now, stops: buildStops(accepted) },
      requests: state.requests.map((request) => (request.status === 'accepted' ? { ...request, status: 'in_trip' } : request.status === 'pending' ? { ...request, status: 'expired' } : request)),
    });
    return true;
  },

  arriveAtStop: (stopId, now = Date.now()) =>
    set((state) => (state.trip ? { trip: { ...state.trip, stops: state.trip.stops.map((stop) => (stop.id === stopId && stop.status === 'pending' ? { ...stop, status: 'arrived', arrivedAt: now } : stop)) } } : {})),

  verifyPickupPin: (stopId, pin, now = Date.now()) => {
    const state = get();
    const stop = state.trip?.stops.find((item) => item.id === stopId);
    const request = state.requests.find((item) => item.id === stop?.requestId);
    if (!state.trip || !stop || !request || stop.kind !== 'pickup' || stop.status !== 'arrived' || stop.pinAttemptsLeft <= 0) {
      return { ok: false, attemptsLeft: stop?.pinAttemptsLeft ?? 0 };
    }
    const ok = request.pin !== '' && pin === request.pin;
    const result = { ok, attemptsLeft: ok ? stop.pinAttemptsLeft : stop.pinAttemptsLeft - 1 };
    state.applyPinResult(stopId, result, now);
    return result;
  },

  applyPinResult: (stopId, { ok, attemptsLeft }, now = Date.now()) =>
    set((state) => {
      if (!state.trip) return {};
      return {
        trip: {
          ...state.trip,
          stops: state.trip.stops.map((item) => {
            if (item.id !== stopId) return item;
            if (!ok) return { ...item, pinAttemptsLeft: attemptsLeft };
            return { ...item, status: 'boarded' as const, waitedMinutes: item.arrivedAt ? (now - item.arrivedAt) / 60_000 : 0, pinAttemptsLeft: attemptsLeft };
          }),
        },
      };
    }),

  applyPlan: (stopIds, plannedPath) =>
    set((state) => {
      if (!state.trip) return {};
      const rank = new Map(stopIds.map((id, index) => [id, index]));
      // Only stops still ahead are reordered; served ones keep their place.
      const done = state.trip.stops.filter((stop) => stop.status !== 'pending' && stop.status !== 'arrived');
      const ahead = state.trip.stops.filter((stop) => stop.status === 'pending' || stop.status === 'arrived');
      const ordered = [...ahead].sort((a, b) => (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER));
      return { trip: { ...state.trip, stops: [...done, ...ordered], ...(plannedPath ? { plannedPath: [...plannedPath] } : {}) } };
    }),

  markNoShow: (stopId) =>
    set((state) => {
      if (!state.trip) return {};
      const stop = state.trip.stops.find((item) => item.id === stopId);
      if (!stop || stop.kind !== 'pickup' || stop.status !== 'arrived') return {};
      return {
        trip: {
          ...state.trip,
          stops: state.trip.stops.map((item) => {
            if (item.id === stopId) return { ...item, status: 'no_show' as const };
            if (item.requestId === stop.requestId && item.kind === 'dropoff') return { ...item, status: 'skipped' as const };
            return item;
          }),
        },
      };
    }),

  completeDropoff: (stopId) =>
    set((state) => (state.trip ? { trip: { ...state.trip, stops: state.trip.stops.map((stop) => (stop.id === stopId && stop.kind === 'dropoff' ? { ...stop, status: 'dropped' } : stop)) } } : {})),

  finishTrip: (now = Date.now()) => {
    const state = get();
    const trip = state.trip;
    const route = state.routes.find((item) => item.id === trip?.routeId);
    if (!trip || !route || trip.stops.some((stop) => stop.status === 'pending' || stop.status === 'arrived')) return null;
    const tripRequestIds = new Set(trip.stops.map((stop) => stop.requestId));
    const accepted = state.requests.filter((request) => tripRequestIds.has(request.id));
    const entry = { ...summarizeTrip({ id: `trip-${now}`, dayIndex: weekdayOf(new Date(now)) - 1, route, accepted, stops: trip.stops }), dateIso: new Date(now).toISOString() };
    set({
      trip: null,
      offer: null,
      routes: state.routes.filter((item) => !item.oneOff),
      history: [...state.history, entry],
      requests: state.requests.map((request) => (tripRequestIds.has(request.id) ? { ...request, status: 'done' } : request)),
    });
    return entry;
  },

  ratePassenger: (requestId, stars) => set((state) => ({ ratings: { ...state.ratings, [requestId]: Math.max(1, Math.min(5, Math.round(stars))) } })),

  connectRemote: (driverId) =>
    set({ ...initial(), source: 'supabase', driverId, routes: [], history: [], requests: [], documents: [], syncing: true }),

  hydrate: (snapshot, now = Date.now()) =>
    set((state) => {
      const live = snapshot.routes.filter((route) => route.status === 'draft' || route.status === 'published');
      const byId = new Map(snapshot.routes.map((route) => [route.id, route]));
      // A passenger who cancelled before boarding leaves the trip; a no-show stays on it for the summary.
      const cancelled = new Set(snapshot.bookings.filter((booking) => ['declined', 'expired'].includes(toLocalStatus(booking.status))).map((booking) => booking.id));
      const leaving = new Set(state.trip?.stops.filter((stop) => stop.kind === 'pickup' && (stop.status === 'pending' || stop.status === 'arrived') && cancelled.has(stop.requestId)).map((stop) => stop.requestId) ?? []);
      const trip = state.trip && leaving.size > 0 ? { ...state.trip, stops: state.trip.stops.filter((stop) => !leaving.has(stop.requestId)), plannedPath: undefined } : state.trip;
      const tripIds = new Set(trip?.stops.map((stop) => stop.requestId) ?? []);
      const requests: DriverRequest[] = snapshot.bookings.flatMap((booking) => {
        const route = byId.get(booking.routeId);
        if (!route || (route.status !== 'draft' && route.status !== 'published')) return [];
        // An old one-off offer nobody closed must not mix with today's passengers.
        if (!route.isRecurring && !tripIds.has(booking.id) && Date.parse(route.departureTime) < now - STALE_OFFER_MS) return [];
        const local = toLocalStatus(booking.status);
        const status: RequestStatus = tripIds.has(booking.id) && (local === 'accepted' || local === 'in_trip') ? 'in_trip' : local;
        // The server sets the answer deadline; older rows fall back to the departure time.
        const expiresAt = booking.expiresAt ? Date.parse(booking.expiresAt) : Date.parse(route.departureTime);
        return [{ ...toRequestTemplate(booking, route), status, routeId: route.id, expiresAt }];
      });
      const offerRoute = live.filter((route) => !route.isRecurring && route.status === 'published' && Date.parse(route.departureTime) > now).at(-1);
      const offer: QuickOffer | null = offerRoute
        ? {
            routeId: offerRoute.id,
            destination: toLocalRoute(offerRoute).to,
            waitMinutes: Math.max(1, Math.round((Date.parse(offerRoute.departureTime) - now) / 60_000)),
            seats: offerRoute.totalSeats,
            createdAt: state.offer?.routeId === offerRoute.id ? state.offer.createdAt : now,
            expiresAt: Date.parse(offerRoute.departureTime),
          }
        : null;
      return { routes: live.map(toLocalRoute), requests, trip, offer, history: toHistory(snapshot.routes, snapshot.bookings), lastSyncedAt: now, syncing: false, syncError: null };
    }),

  setSync: (patch) => set(patch),

  reset: () => set(initial()),
}));

export { MAX_PIN_ATTEMPTS };
