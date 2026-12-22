import { supabaseDriverRemote, type DriverRemote, type RoutePatch } from '@/features/database/driver-repository';
import { estimatedLegCost } from '@domain/engines/stop-sequencer';

import { computeGoogleLegMatrix, computeGoogleRouteVia, computeRoute, getCurrentPoint, hasGoogleMapsApiKey, searchPlaces } from '@/features/maps/google-maps-service';
import type { GeoPoint } from '@/features/maps/types';
import { ubLandmarks } from '@/features/maps/ub-landmarks';

import { driverStartGeo, type RecurringRoute, type Weekday } from './fixtures';
import { roadKm } from './remote-mapping';
import { useDriverStore, type OfferInput, type PinResult } from './store';
import { lastKnownStop, matrixLegCost, orderTrip, replanScope, ridersSignature, tripPoints } from './trip-plan';

/**
 * Driver commands. In demo mode they only change the local store; after a
 * Supabase sign-in they also write to `driver_routes` / `bookings` and then
 * re-read the database so the screen shows what the server accepted.
 *
 * Booking transitions are written by the client (boarding goes through
 * `start_ride`, which checks the passenger's code), but the database checks each
 * one (who, from which state, before the deadline, seats left) and keeps
 * `available_seats` itself: see supabase/migrations/20261215065650_ride_request_flow.sql.
 */

let remote: DriverRemote = supabaseDriverRemote;
/** Tests swap in a fake database. */
export function setDriverRemote(next: DriverRemote): void {
  remote = next;
  plannedSignature = '';
  savedPlanRoute = null;
}

/** Where the demo driver starts when GPS is unavailable. */
export const DEFAULT_ORIGIN: GeoPoint = driverStartGeo;

/** Places the driver can tap on the quick-offer map. */
export const knownPlaces: Record<string, GeoPoint> = {
  'Зайсан': { latitude: 47.887, longitude: 106.916 },
  [ubLandmarks.sukhbaatarSquare.name]: ubLandmarks.sukhbaatarSquare.location,
  [ubLandmarks.shangriLa.name]: ubLandmarks.shangriLa.location,
  'МУИС, 2-р байр': { latitude: 47.9228, longitude: 106.9214 },
  [ubLandmarks.stateDepartmentStore.name]: ubLandmarks.stateDepartmentStore.location,
  [ubLandmarks.ubDepartmentStore.name]: ubLandmarks.ubDepartmentStore.location,
  'Гэр — 32-р хороо': { latitude: 47.9405, longitude: 106.8505 },
  'Ажил — Сүхбаатарын талбай': { latitude: 47.9189, longitude: 106.9177 },
};

const store = () => useDriverStore.getState();
const isRemote = () => store().source === 'supabase' && store().driverId !== null;

export async function resolvePlace(name: string): Promise<GeoPoint | null> {
  const trimmed = name.trim();
  if (knownPlaces[trimmed]) return knownPlaces[trimmed];
  try {
    const [first] = await searchPlaces(trimmed);
    return first?.location ?? null;
  } catch {
    return null;
  }
}

/**
 * The road path a route will follow. Passengers walk to it, so it is saved with
 * the route. A route with no path at all would fall back to the old detour rule,
 * which refuses everyone when the driver allows no detour.
 */
async function roadPath(origin: GeoPoint, destination: GeoPoint): Promise<GeoPoint[]> {
  try {
    const route = await computeRoute(origin, destination);
    if (route.coordinates.length > 1) return [...route.coordinates];
  } catch {
    // Without Google's path a straight line still lets passengers meet the route.
  }
  return [origin, destination];
}

async function guarded<T>(work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (error) {
    store().setSync({ syncing: false, syncError: error instanceof Error ? error.message : 'Өгөгдлийн сантай холбогдож чадсангүй.' });
    return null;
  }
}

export async function refreshDriverData(): Promise<boolean> {
  const { driverId } = store();
  if (!isRemote() || !driverId) return false;
  store().setSync({ syncing: true });
  const snapshot = await guarded(() => remote.fetchSnapshot(driverId));
  if (!snapshot) return false;
  store().hydrate(snapshot);
  replanIfChanged();
  return true;
}

/** Runs a database write, then re-reads so local state matches the server. */
async function write(work: () => Promise<unknown>): Promise<boolean> {
  if (!isRemote()) return true;
  const ok = (await guarded(work)) !== null;
  await refreshDriverData();
  return ok;
}

function nextDeparture(time: string, days: readonly Weekday[], now = new Date()): Date {
  const [hours, minutes] = time.split(':').map(Number);
  for (let offset = 0; offset < 8; offset += 1) {
    const candidate = new Date(now);
    candidate.setDate(now.getDate() + offset);
    candidate.setHours(hours, minutes, 0, 0);
    const weekday = (candidate.getDay() === 0 ? 7 : candidate.getDay()) as Weekday;
    if (days.includes(weekday) && candidate.getTime() > now.getTime()) return candidate;
  }
  const fallback = new Date(now);
  fallback.setHours(hours, minutes, 0, 0);
  return fallback;
}

export async function publishOffer(input: OfferInput): Promise<{ ok: boolean; message?: string }> {
  if (!isRemote()) {
    store().publishOffer(input);
    return { ok: true };
  }
  const destination = input.destinationGeo ?? await resolvePlace(input.destination);
  if (!destination) return { ok: false, message: 'Очих газрыг газрын зураг дээрээс олж чадсангүй. Жагсаалтаас сонгоно уу.' };
  const origin = await getCurrentPoint().catch(() => null);
  if (!origin) return { ok: false, message: 'Таны байршлыг тогтоож чадсангүй. Байршлын зөвшөөрөл өгөөд дахин оролдоно уу.' };
  const { driverId, offer } = store();
  const path = await roadPath(origin, destination);
  const created = await guarded(() => remote.createRoute(driverId as string, {
    origin,
    destination,
    path,
    departureTime: new Date(Date.now() + input.waitMinutes * 60_000),
    isRecurring: false,
    seats: input.seats,
    maxDetourKm: input.maxDetourKm ?? 0,
    femaleOnly: false,
  }));
  if (!created) return { ok: false, message: store().syncError ?? undefined };
  if (offer && offer.routeId !== created.id) {
    const previous = offer.routeId;
    const leftover = pendingOn(previous);
    await guarded(async () => {
      await Promise.all(leftover.map((id) => remote.setBookingStatus(id, 'CANCELLED')));
      await remote.updateRoute(previous, { status: 'cancelled' });
    });
  }
  store().publishOffer({ ...input, routeId: created.id, routeKm: roadKm(origin, destination, 12) });
  await refreshDriverData();
  return { ok: true };
}

export async function saveRecurringRoute(route: RecurringRoute, isNew: boolean): Promise<{ ok: boolean; message?: string }> {
  if (!isRemote()) {
    store().saveRoute(route);
    return { ok: true };
  }
  const [origin, destination] = await Promise.all([route.fromGeo ?? resolvePlace(route.from), route.toGeo ?? resolvePlace(route.to)]);
  if (!origin || !destination) return { ok: false, message: 'Хаанаас, хаашаа гэсэн газрыг олж чадсангүй. Санал болгосон жагсаалтаас сонгох эсвэл газрын зураг дээр дарна уу.' };
  const departureTime = nextDeparture(route.departureTime, route.days);
  const { driverId } = store();
  // The way the driver picked among Google's options; otherwise Google's first.
  const path = route.path && route.path.length > 1 ? [...route.path] : await roadPath(origin, destination);
  if (isNew) {
    const created = await guarded(() => remote.createRoute(driverId as string, { origin, destination, path, departureTime, isRecurring: true, seats: route.seats, maxDetourKm: route.maxDetourKm, femaleOnly: false }));
    await refreshDriverData();
    return created ? { ok: true } : { ok: false, message: store().syncError ?? undefined };
  }
  const booked = route.availableSeats !== undefined ? Math.max(0, (store().routes.find((item) => item.id === route.id)?.seats ?? route.seats) - route.availableSeats) : 0;
  // available_seats is recomputed by the database from the accepted bookings.
  // Routes are open to everyone: saving also clears a women-only flag left from before.
  const patch: RoutePatch = { origin, destination, path, departureTime, totalSeats: Math.max(route.seats, booked), maxDetourKm: route.maxDetourKm, femaleOnly: false };
  const ok = await write(() => remote.updateRoute(route.id, patch));
  return ok ? { ok } : { ok, message: store().syncError ?? undefined };
}

export async function toggleRoute(routeId: string): Promise<void> {
  const route = store().routes.find((item) => item.id === routeId);
  store().toggleRoute(routeId);
  if (!route) return;
  // Switching a recurring route back on also moves it to its next run, in case its stored time has passed.
  const resume = !route.active && !route.oneOff;
  await write(() => remote.updateRoute(routeId, { status: route.active ? 'draft' : 'published', ...(resume ? { departureTime: nextDeparture(route.departureTime, route.days) } : {}) }));
}

/**
 * Accepts requests one by one: the database refuses a request that expired,
 * was cancelled meanwhile or no longer fits in the car, and the others still go
 * through. Returns how many the server (or the demo store) accepted.
 */
export async function acceptRequests(ids: readonly string[]): Promise<number> {
  const before = new Set(store().requests.filter((request) => request.status === 'accepted').map((request) => request.id));
  const count = store().acceptMany(ids);
  if (!isRemote()) {
    replanIfChanged();
    return count;
  }
  const accepted = store().requests.filter((request) => request.status === 'accepted' && !before.has(request.id));
  let confirmed = 0;
  const failures: string[] = [];
  for (const request of accepted) {
    try {
      await remote.setBookingStatus(request.id, 'ACCEPTED');
      confirmed += 1;
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
  }
  await refreshDriverData();
  if (failures.length) store().setSync({ syncError: failures[0] });
  replanIfChanged();
  return confirmed;
}

/** The driver says no: the passenger sees "declined" and can pick another car. */
export async function declineRequests(ids: readonly string[]): Promise<void> {
  ids.forEach((id) => store().declineRequest(id));
  await write(() => Promise.all(ids.map((id) => remote.setBookingStatus(id, 'REJECTED'))));
}

/** Starts the trip, then plans the order of its stops and the road path through them. */
export function startTrip(): boolean {
  const started = store().startTrip();
  if (started) void planTrip();
  return started;
}

let plannedSignature = '';
let planRun = 0;
/** The route whose planned_polyline this app last wrote. */
let savedPlanRoute: string | null = null;

/** Plans again when the riders to serve changed (a booking accepted, cancelled, or a no-show). */
function replanIfChanged(): void {
  const signature = ridersSignature(store());
  if (signature === plannedSignature) return;
  void planTrip();
}

/** The saved path passes riders' addresses, so it goes once nobody on that route is left to serve. */
async function clearUnusedPlan(): Promise<void> {
  const routeId = savedPlanRoute;
  if (!routeId || !isRemote()) return;
  const state = store();
  const inUse = state.trip?.routeId === routeId
    ? state.trip.stops.length > 0
    : state.requests.some((request) => request.routeId === routeId && request.status === 'accepted');
  if (inUse) return;
  savedPlanRoute = null;
  await remote.updateRoute(routeId, { plannedPath: null }).catch(() => { savedPlanRoute ??= routeId; });
}

/** Where the car is mid-trip: GPS, else the stop it is at or served last. */
async function carPoint(routeStart: GeoPoint): Promise<GeoPoint> {
  const stop = lastKnownStop(store().trip?.stops ?? []);
  const request = store().requests.find((item) => item.id === stop?.requestId);
  const fallback = stop && request ? (stop.kind === 'pickup' ? request.pickupGeo : request.dropoffGeo) : routeStart;
  return getCurrentPoint().catch(() => fallback);
}

/**
 * Orders the riders' pickups and drop-offs with the domain sequencer (Dijkstra
 * over the trip's states), on road times from Google's route matrix (straight
 * line × 1.3 at 22 km/h without a key or when it fails), then gets the road
 * path through them and saves it as the route's planned_polyline. Runs when
 * the trip starts and whenever a booking is accepted or cancelled; mid-trip it
 * plans from the car's position with the riders on board. Any failure leaves
 * the current order, so the driver is never blocked.
 */
export async function planTrip(): Promise<void> {
  const scope = replanScope(store());
  plannedSignature = ridersSignature(store());
  const run = ++planRun;
  const duringTrip = store().trip !== null;
  await clearUnusedPlan();
  // Before the trip a plan is only worth making to save it with the route.
  if (!scope || (!store().trip && !isRemote())) return;
  const route = store().routes.find((item) => item.id === scope.routeId);
  const wanted = new Set(scope.riderIds);
  const riders = store().requests.filter((request) => wanted.has(request.id));
  const routeStart = route?.fromGeo ?? route?.remote?.origin ?? null;
  const destination = route?.toGeo ?? route?.remote?.destination ?? null;
  if (!route || !routeStart || !destination || riders.length === 0) return;
  const origin = scope.midTrip ? await carPoint(routeStart) : routeStart;
  const { keys, points } = tripPoints(origin, destination, riders);
  const estimate = estimatedLegCost(points);
  let cost = estimate;
  if (hasGoogleMapsApiKey()) {
    try {
      cost = matrixLegCost(keys, await computeGoogleLegMatrix(keys.map((key) => points[key])), estimate);
    } catch {
      // The estimate still gives a sound order.
    }
  }
  const plan = orderTrip(riders, cost, route.seats, scope.onboard);
  if (!plan) return;
  let path: GeoPoint[] = [origin, ...plan.stops, destination];
  if (hasGoogleMapsApiKey()) {
    try {
      const road = await computeGoogleRouteVia(origin, destination, plan.stops);
      if (road.coordinates.length > 1) path = [...road.coordinates];
    } catch {
      // Straight lines between the stops still show the order.
    }
  }
  // A newer plan started meanwhile, or the trip ended.
  if (run !== planRun || (duringTrip && !store().trip)) return;
  if (store().trip) store().applyPlan(plan.stopIds, path);
  if (!isRemote()) return;
  // Saving the plan is a convenience: a failure (offline, or a database that
  // doesn't have planned_polyline yet) must not show the driver an error.
  await remote.updateRoute(route.id, { plannedPath: path }).then(() => { savedPlanRoute = route.id; }, () => undefined);
}

/** With Supabase the server compares the code and starts the ride; the app never sees the right one. */
export async function verifyPickupPin(stopId: string, pin: string): Promise<PinResult> {
  if (!isRemote()) return store().verifyPickupPin(stopId, pin);
  const stop = store().trip?.stops.find((item) => item.id === stopId);
  if (!stop || stop.kind !== 'pickup' || stop.status !== 'arrived') return { ok: false, attemptsLeft: stop?.pinAttemptsLeft ?? 0 };
  try {
    const result = await remote.startRide(stop.requestId, pin);
    store().applyPinResult(stopId, result);
    await refreshDriverData();
    return result;
  } catch (error) {
    // Not checked, so it does not count as a wrong code.
    return { ok: false, attemptsLeft: stop.pinAttemptsLeft, message: error instanceof Error ? error.message : 'Код шалгаж чадсангүй. Дахин оролдоно уу.' };
  }
}

export async function markNoShow(stopId: string): Promise<void> {
  const bookingId = store().trip?.stops.find((stop) => stop.id === stopId)?.requestId;
  store().markNoShow(stopId);
  replanIfChanged();
  // The database gives the seat back when the booking leaves ACCEPTED.
  if (bookingId) await write(() => remote.setBookingStatus(bookingId, 'CANCELLED', 'no_show'));
}

export async function completeDropoff(stopId: string): Promise<void> {
  const bookingId = store().trip?.stops.find((stop) => stop.id === stopId)?.requestId;
  store().completeDropoff(stopId);
  if (bookingId) await write(() => remote.setBookingStatus(bookingId, 'COMPLETED'));
}

/** Passengers still waiting on a route that is closing get a clear "cancelled". */
function pendingOn(routeId: string): string[] {
  return store().requests.filter((request) => request.routeId === routeId && request.status === 'pending').map((request) => request.id);
}

export async function finishTrip() {
  const routeId = store().trip?.routeId;
  const leftover = routeId ? pendingOn(routeId) : [];
  const entry = store().finishTrip();
  if (entry && routeId) {
    const route = store().routes.find((item) => item.id === routeId);
    // A recurring route stays published for its next run; a quick offer is done.
    if (!route || route.oneOff !== false) {
      await write(async () => {
        await Promise.all(leftover.map((id) => remote.setBookingStatus(id, 'CANCELLED')));
        await remote.updateRoute(routeId, { status: 'completed' });
      });
    }
  }
  return entry;
}

export async function cancelOffer(): Promise<void> {
  const { offer, requests } = store();
  const routeId = offer?.routeId ?? requests.find((request) => request.status === 'accepted')?.routeId;
  const affected = requests.filter((request) => request.routeId === routeId && (request.status === 'accepted' || request.status === 'pending')).map((request) => request.id);
  store().cancelOffer();
  if (!routeId) return;
  const isOffer = offer?.routeId === routeId;
  await write(async () => {
    await Promise.all(affected.map((id) => remote.setBookingStatus(id, 'CANCELLED')));
    if (isOffer) await remote.updateRoute(routeId, { status: 'cancelled' });
  });
}
