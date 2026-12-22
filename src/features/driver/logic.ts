import { calculatePassengerFare, PRICING_PARAMETERS } from '@domain/engines/pricing';
import { alongPathLegCost, bestSequence, MAX_RIDERS, stopKey } from '@domain/engines/stop-sequencer';

import { distanceBetweenPointsKm } from '@/features/database/postgis';
import type { GeoPoint } from '@/features/maps/types';

import type { DriverDocument, HistoryEntry, RecurringRoute, RequestTemplate, Weekday } from './fixtures';

/** AI-92 3,330₮/L × 0.09 L/km (project spec). */
export const FUEL_COST_PER_KM = 300;
export const MAX_PIN_ATTEMPTS = 5;
export const REQUEST_TTL_SECONDS = 90;
export const DOCUMENT_REMINDER_DAYS = 14;

/** 1 = Monday … 7 = Sunday (Mongolian week). */
export function weekdayOf(date: Date): Weekday {
  const day = date.getDay();
  return (day === 0 ? 7 : day) as Weekday;
}

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Today's active routes, earliest first; the first one not yet 30+ min past is "next". */
export function todaysRoutes(routes: readonly RecurringRoute[], now: Date): { next: RecurringRoute | null; all: RecurringRoute[] } {
  const today = weekdayOf(now);
  const all = routes.filter((route) => route.active && route.days.includes(today)).sort((a, b) => minutesOf(a.departureTime) - minutesOf(b.departureTime));
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const next = all.find((route) => minutesOf(route.departureTime) >= nowMinutes - 30) ?? all[all.length - 1] ?? null;
  return { next, all };
}

export type PassengerShare = { id: string; fareMnt: number; driverShareMnt: number };
export type TripEconomics = {
  passengers: number;
  revenueMnt: number;
  fuelCostMnt: number;
  vehicleCostMnt: number;
  coveragePercent: number;
  withinCostCap: boolean;
  shares: PassengerShare[];
};

/**
 * Driver-side economics for a set of passengers on one route. Each fare uses the
 * domain cost-sharing rule with n = number of passengers; the 10% fee comes out
 * of the driver share. Coverage is measured against fuel; the cap against the
 * full vehicle cost (≤ 100%, risk R2).
 */
export function tripEconomics(routeKm: number, passengers: readonly Pick<RequestTemplate, 'id' | 'sharedKm' | 'detourKm'>[]): TripEconomics {
  const detourKm = passengers.reduce((sum, passenger) => sum + passenger.detourKm, 0);
  const fuelCostMnt = Math.round((routeKm + detourKm) * FUEL_COST_PER_KM);
  const vehicleCostMnt = Math.round((routeKm + detourKm) * PRICING_PARAMETERS.vehicleCostPerKm);
  const shares = passengers.map((passenger) => {
    // Detours are a shared trip cost, so every fare is capped against the total detour (domain semantics).
    const fare = calculatePassengerFare({ passengerCount: passengers.length, sharedDistanceKm: passenger.sharedKm, additionalDetourKm: detourKm });
    const platform = Math.round(fare.farePerPassenger * PRICING_PARAMETERS.platformFeeRate);
    return { id: passenger.id, fareMnt: fare.farePerPassenger, driverShareMnt: fare.farePerPassenger - platform };
  });
  const revenueMnt = shares.reduce((sum, share) => sum + share.driverShareMnt, 0);
  return {
    passengers: passengers.length,
    revenueMnt,
    fuelCostMnt,
    vehicleCostMnt,
    coveragePercent: fuelCostMnt > 0 ? Math.round((100 * revenueMnt) / fuelCostMnt) : 0,
    withinCostCap: revenueMnt <= vehicleCostMnt,
    shares,
  };
}

/** "Accept this request?" preview: what the driver gains and how coverage changes. */
export function previewRequest(routeKm: number, accepted: readonly RequestTemplate[], candidate: RequestTemplate) {
  const before = tripEconomics(routeKm, accepted);
  const after = tripEconomics(routeKm, [...accepted, candidate]);
  return {
    before,
    after,
    candidateShareMnt: after.shares.find((share) => share.id === candidate.id)?.driverShareMnt ?? 0,
    extraRevenueMnt: after.revenueMnt - before.revenueMnt,
  };
}

/** Women-only drivers see only female passengers; luggage requests need luggage allowed. */
export function visibleRequests<T extends Pick<RequestTemplate, 'gender' | 'luggage'>>(requests: readonly T[], prefs: { womenOnlyPassengers: boolean; luggageOk: boolean }): T[] {
  return requests.filter((request) => (!prefs.womenOnlyPassengers || request.gender === 'female') && (prefs.luggageOk || !request.luggage));
}

export type StopStatus = 'pending' | 'arrived' | 'boarded' | 'dropped' | 'no_show' | 'skipped';
export type TripStop = {
  id: string;
  requestId: string;
  kind: 'pickup' | 'dropoff';
  label: string;
  passengerName: string;
  position: number;
  status: StopStatus;
  arrivedAt: number | null;
  waitedMinutes: number;
  pinAttemptsLeft: number;
};

/**
 * Pickups and drop-offs in the order the car serves them. Up to three riders
 * go through the domain stop sequencer (every pickup before its drop-off, the
 * fastest order along the path); a larger car falls back to path order.
 */
export function buildStops(accepted: readonly RequestTemplate[]): TripStop[] {
  const stops: TripStop[] = accepted.flatMap((request) => [
    { id: `${request.id}:pickup`, requestId: request.id, kind: 'pickup' as const, label: request.pickup, passengerName: request.passengerName, position: request.pickupAt, status: 'pending' as const, arrivedAt: null, waitedMinutes: 0, pinAttemptsLeft: MAX_PIN_ATTEMPTS },
    { id: `${request.id}:dropoff`, requestId: request.id, kind: 'dropoff' as const, label: request.dropoff, passengerName: request.passengerName, position: request.dropoffAt, status: 'pending' as const, arrivedAt: null, waitedMinutes: 0, pinAttemptsLeft: MAX_PIN_ATTEMPTS },
  ]);
  const byPosition = [...stops].sort((a, b) => a.position - b.position || (a.kind === 'pickup' ? -1 : 1));
  if (accepted.length === 0 || accepted.length > MAX_RIDERS) return byPosition;
  const along: Record<string, number> = { start: 0, end: 1 };
  for (const stop of stops) along[stopKey(stop.requestId, stop.kind)] = stop.position;
  // Positions are shares of the route; the server already checked seats and detour.
  const result = bestSequence(accepted.map((request) => ({ id: request.id })), alongPathLegCost(along), { seats: accepted.length, maxDetourKm: Number.POSITIVE_INFINITY });
  if (!result.ok) return byPosition;
  const byKey = new Map(stops.map((stop) => [stopKey(stop.requestId, stop.kind), stop]));
  return result.plan.stops.flatMap((stop) => byKey.get(stop.key) ?? []);
}

export function currentStop(stops: readonly TripStop[]): TripStop | null {
  return stops.find((stop) => stop.status === 'pending' || stop.status === 'arrived') ?? null;
}

/** Waiting fee after 3 free minutes, capped by the cost-sharing rule (domain). */
export function waitingFeeMnt(request: Pick<RequestTemplate, 'sharedKm' | 'detourKm'>, passengers: number, waitedMinutes: number, totalDetourKm = request.detourKm): number {
  return calculatePassengerFare({ passengerCount: Math.max(1, passengers), sharedDistanceKm: request.sharedKm, additionalDetourKm: totalDetourKm, waitingMinutes: Math.max(0, waitedMinutes) }).waitingFee;
}

/** Turns a finished trip into a history entry. No-shows pay nothing in demo mode. */
export function summarizeTrip(input: { id: string; dayIndex: number; route: RecurringRoute; accepted: readonly RequestTemplate[]; stops: readonly TripStop[] }): HistoryEntry {
  const noShowIds = new Set(input.stops.filter((stop) => stop.status === 'no_show').map((stop) => stop.requestId));
  const riders = input.accepted.filter((request) => !noShowIds.has(request.id));
  // Fares were agreed with everyone who accepted; a no-show never raises the others' price.
  const economics = tripEconomics(input.route.routeKm, input.accepted);
  const totalDetourKm = input.accepted.reduce((sum, request) => sum + request.detourKm, 0);
  const waiting = input.stops
    .filter((stop) => stop.kind === 'pickup' && stop.status === 'boarded')
    .reduce((sum, stop) => {
      const request = input.accepted.find((item) => item.id === stop.requestId);
      return request ? sum + waitingFeeMnt(request, input.accepted.length, stop.waitedMinutes, totalDetourKm) : sum;
    }, 0);
  const waitingDriverShare = waiting - Math.round(waiting * PRICING_PARAMETERS.platformFeeRate);
  const ridersRevenue = economics.shares.filter((share) => !noShowIds.has(share.id)).reduce((sum, share) => sum + share.driverShareMnt, 0);
  return {
    id: input.id,
    dayIndex: input.dayIndex,
    label: `${input.route.departureTime} ${input.route.from.split(' — ')[0]} → ${input.route.to.split(' — ')[0]}`,
    passengers: riders.length,
    noShows: noShowIds.size,
    passengerKm: riders.reduce((sum, request) => sum + request.sharedKm, 0),
    vehicleKm: input.route.routeKm + riders.reduce((sum, request) => sum + request.detourKm, 0),
    earningsMnt: ridersRevenue + waitingDriverShare,
    waitingFeeMnt: waiting,
    co2Kg: null,
  };
}

export type WeekSummary = {
  trips: number;
  passengers: number;
  passengerKm: number;
  vehicleKm: number;
  earningsMnt: number;
  fuelCostMnt: number;
  coveragePercent: number;
  co2Kg: number;
  pendingCo2Trips: number;
  byDay: number[];
};

/** Monday 00:00 of the week that contains `now`, local time. */
export function startOfWeek(now: Date): Date {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (weekdayOf(start) - 1));
  return start;
}

/** This week's trips only: a dated entry from last week must not land on this week's bars. */
export function summarizeWeek(allHistory: readonly HistoryEntry[], now = new Date()): WeekSummary {
  const weekStart = startOfWeek(now).getTime();
  const history = allHistory.filter((entry) => !entry.dateIso || Date.parse(entry.dateIso) >= weekStart);
  const byDay = [0, 0, 0, 0, 0, 0, 0];
  for (const entry of history) byDay[entry.dayIndex] += entry.earningsMnt;
  const vehicleKm = history.reduce((sum, entry) => sum + entry.vehicleKm, 0);
  const earningsMnt = history.reduce((sum, entry) => sum + entry.earningsMnt, 0);
  const fuelCostMnt = Math.round(vehicleKm * FUEL_COST_PER_KM);
  return {
    trips: history.length,
    passengers: history.reduce((sum, entry) => sum + entry.passengers, 0),
    passengerKm: history.reduce((sum, entry) => sum + entry.passengerKm, 0),
    vehicleKm,
    earningsMnt,
    fuelCostMnt,
    coveragePercent: fuelCostMnt > 0 ? Math.round((100 * earningsMnt) / fuelCostMnt) : 0,
    co2Kg: Math.round(history.reduce((sum, entry) => sum + (entry.co2Kg ?? 0), 0) * 100) / 100,
    pendingCo2Trips: history.filter((entry) => entry.co2Kg === null).length,
    byDay,
  };
}

export function documentReminders(documents: readonly DriverDocument[], windowDays = DOCUMENT_REMINDER_DAYS): DriverDocument[] {
  return documents.filter((document) => document.expiresInDays <= windowDays).sort((a, b) => a.expiresInDays - b.expiresInDays);
}

export type StopGroup<T extends Pick<RequestTemplate, 'pickup' | 'stopDistanceKm' | 'pickupXY'>> = {
  stop: string;
  distanceKm: number;
  xy: T['pickupXY'];
  requests: T[];
};

/** "Ойролцоох буудлууд": waiting passengers grouped by pickup stop, nearest first. */
export function groupByStop<T extends Pick<RequestTemplate, 'pickup' | 'stopDistanceKm' | 'pickupXY'> & { pickupGeo?: GeoPoint }>(requests: readonly T[], from?: GeoPoint): StopGroup<T>[] {
  const groups = new Map<string, StopGroup<T>>();
  for (const request of requests) {
    const distanceKm = from && request.pickupGeo ? Math.round(distanceBetweenPointsKm(from, request.pickupGeo) * 10) / 10 : request.stopDistanceKm;
    const group: StopGroup<T> = groups.get(request.pickup) ?? { stop: request.pickup, distanceKm, xy: request.pickupXY, requests: [] as T[] };
    group.requests.push(request);
    groups.set(request.pickup, group);
  }
  return [...groups.values()].sort((a, b) => a.distanceKm - b.distanceKm);
}

/** Average UB peak speed ≈ 22 km/h, plus each accepted detour. */
export const AVERAGE_SPEED_KMH = 22;
export function tripMinutes(routeKm: number, passengers: readonly Pick<RequestTemplate, 'extraMinutes'>[]): number {
  return Math.round((routeKm / AVERAGE_SPEED_KMH) * 60 + passengers.reduce((sum, passenger) => sum + passenger.extraMinutes, 0));
}

/** HH:MM `minutes` from `now`. */
export function clockAfter(now: Date, minutes: number): string {
  const date = new Date(now.getTime() + minutes * 60_000);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
