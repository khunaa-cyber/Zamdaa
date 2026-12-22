import { z } from 'zod';

import type { GeoPoint } from '@/features/maps/types';
import { decodePostgisPoint, decodeRoutePath, routePathSchema, toLineEwkt } from './postgis';
import { readReply } from './read';
import { supabase } from './supabase';

/**
 * Driver-side reads and writes against the team's schema
 * (supabase/migrations/202612020001_initial_zamdaa_schema.sql). Every call runs
 * as the signed-in driver, so RLS limits it to the driver's own routes and the
 * bookings on them. Prices, payments and payouts are not written here (D07).
 */

export type RouteStatus = 'draft' | 'published' | 'cancelled' | 'completed';
export type BookingStatus = 'REQUESTED' | 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'REJECTED' | 'EXPIRED';
export const BOOKING_STATUSES = ['REQUESTED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED'] as const;

const numeric = z.union([z.number(), z.string()]).transform((value) => Number(value));
const nullableNumeric = z.union([z.number(), z.string(), z.null()]).transform((value) => (value === null ? null : Number(value)));

export const routeRowSchema = z.object({
  id: z.string(),
  origin: z.string(),
  destination: z.string(),
  route_polyline: routePathSchema,
  departure_time: z.string(),
  is_recurring: z.boolean(),
  total_seats: z.number().int(),
  available_seats: z.number().int(),
  max_detour_km: numeric,
  female_only: z.boolean(),
  status: z.enum(['draft', 'published', 'cancelled', 'completed']),
});

const passengerSchema = z.object({
  full_name: z.string().nullable(),
  gender: z.string().nullable(),
  rating_avg: numeric,
});

const bookingRowSchema = z.object({
  id: z.string(),
  route_id: z.string(),
  passenger_id: z.string(),
  pickup: z.string(),
  dropoff: z.string(),
  shared_km: nullableNumeric,
  detour_km: nullableNumeric,
  status: z.enum(BOOKING_STATUSES),
  final_price: z.number().int().nullable().optional(),
  created_at: z.string(),
  updated_at: z.string(),
  expires_at: z.string().nullable().optional(),
  profiles: z.union([passengerSchema, z.array(passengerSchema)]).nullable(),
});

export type RemoteRoute = {
  id: string;
  origin: GeoPoint | null;
  destination: GeoPoint | null;
  /** The road path the driver chose (null on routes saved before paths were kept). */
  path: GeoPoint[] | null;
  departureTime: string;
  isRecurring: boolean;
  totalSeats: number;
  availableSeats: number;
  maxDetourKm: number;
  femaleOnly: boolean;
  status: RouteStatus;
};

export type RemoteBooking = {
  id: string;
  routeId: string;
  passengerId: string;
  passengerName: string;
  passengerGender: 'female' | 'male' | null;
  passengerRating: number;
  pickup: GeoPoint | null;
  dropoff: GeoPoint | null;
  sharedKm: number | null;
  detourKm: number | null;
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
  /** Until when the driver can answer a REQUESTED booking (null on older rows). */
  expiresAt: string | null;
  /** The fare the database settled at drop-off; null before that or on older rows. */
  finalPriceMnt: number | null;
};

export type DriverSnapshot = { routes: RemoteRoute[]; bookings: RemoteBooking[] };

export type NewRouteInput = {
  origin: GeoPoint;
  destination: GeoPoint;
  /** The road path the driver will follow; passengers meet it on foot. */
  path?: readonly GeoPoint[];
  departureTime: Date;
  isRecurring: boolean;
  seats: number;
  maxDetourKm: number;
  femaleOnly: boolean;
};

export type RoutePatch = Partial<{ status: RouteStatus; availableSeats: number; totalSeats: number; maxDetourKm: number; femaleOnly: boolean; departureTime: Date; origin: GeoPoint; destination: GeoPoint; path: readonly GeoPoint[]; plannedPath: readonly GeoPoint[] | null }>;

/** The server's answer to a boarding code. */
export type StartRideResult = { ok: boolean; attemptsLeft: number };

/** What the driver store needs from the database; tests pass a fake. */
export type DriverRemote = {
  fetchSnapshot: (driverId: string) => Promise<DriverSnapshot>;
  createRoute: (driverId: string, input: NewRouteInput) => Promise<RemoteRoute>;
  updateRoute: (routeId: string, patch: RoutePatch) => Promise<void>;
  /** `reason` applies to CANCELLED only; the database records a plain driver cancellation without it. */
  setBookingStatus: (bookingId: string, status: BookingStatus, reason?: 'no_show') => Promise<void>;
  /** Checks the passenger's code on the server; the right one starts the ride. */
  startRide: (bookingId: string, pin: string) => Promise<StartRideResult>;
};

/** EWKT for geography columns: PostGIS parses it on insert. */
export function toEwkt(point: GeoPoint): string {
  return `SRID=4326;POINT(${point.longitude.toFixed(6)} ${point.latitude.toFixed(6)})`;
}

export function mapRouteRow(row: z.infer<typeof routeRowSchema>): RemoteRoute {
  return {
    id: row.id,
    origin: decodePostgisPoint(row.origin),
    destination: decodePostgisPoint(row.destination),
    path: decodeRoutePath(row.route_polyline),
    departureTime: row.departure_time,
    isRecurring: row.is_recurring,
    totalSeats: row.total_seats,
    availableSeats: row.available_seats,
    maxDetourKm: row.max_detour_km,
    femaleOnly: row.female_only,
    status: row.status,
  };
}

export function mapBookingRow(row: z.infer<typeof bookingRowSchema>): RemoteBooking {
  const profile = Array.isArray(row.profiles) ? row.profiles[0] ?? null : row.profiles;
  const gender = profile?.gender?.toLowerCase();
  return {
    id: row.id,
    routeId: row.route_id,
    passengerId: row.passenger_id,
    passengerName: profile?.full_name?.trim() || 'Зорчигч',
    passengerGender: gender === 'female' || gender === 'эм' ? 'female' : gender === 'male' || gender === 'эр' ? 'male' : null,
    passengerRating: profile?.rating_avg ?? 0,
    pickup: decodePostgisPoint(row.pickup),
    dropoff: decodePostgisPoint(row.dropoff),
    sharedKm: row.shared_km,
    detourKm: row.detour_km,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at ?? null,
    finalPriceMnt: row.final_price ?? null,
  };
}

const ROUTE_COLUMNS = 'id, origin, destination, route_polyline, departure_time, is_recurring, total_seats, available_seats, max_detour_km, female_only, status';
const BOOKING_COLUMNS = 'id, route_id, passenger_id, pickup, dropoff, shared_km, detour_km, status, final_price, created_at, updated_at, expires_at, profiles!bookings_passenger_id_fkey(full_name, gender, rating_avg)';
const HISTORY_DAYS = 30;

function client() {
  if (!supabase) throw new Error('Сервертэй холбогдох тохиргоо дутуу байна.');
  return supabase;
}

/** Messages raised by the database triggers (supabase/migrations/20261215065650_ride_request_flow.sql). */
const bookingErrors: Record<string, string> = {
  'Request expired': 'Хүсэлтийн хугацаа дууссан байна.',
  'No available seats': 'Сул суудал үлдээгүй байна.',
  'Invalid booking transition': 'Захиалгын төлөв аль хэдийн өөрчлөгдсөн байна.',
  'Driver not approved': 'Баримтаа баталгаажуулсны дараа зорчигч авна уу.',
  'Seats below booked': 'Суудлын тоо авсан зорчигчдоос цөөн байж болохгүй.',
};

const startRideSchema = z.object({ ok: z.boolean(), attempts_left: z.number().int() });

/** RLS refuses a published route from a driver whose documents are not approved. */
function routeError(error: { code?: string; message: string }): string {
  return error.code === '42501' ? 'Баримтаа баталгаажуулсны дараа чиглэл нийтэлнэ үү.' : error.message;
}

function fail(action: string, message: string): never {
  throw new Error(`${action}: ${message}`);
}

export const supabaseDriverRemote: DriverRemote = {
  async fetchSnapshot(driverId) {
    const db = client();
    const since = new Date(Date.now() - HISTORY_DAYS * 24 * 3600_000).toISOString();
    const { data: routeRows, error: routesError } = await db
      .from('driver_routes')
      .select(ROUTE_COLUMNS)
      .eq('driver_id', driverId)
      .or(`status.in.(draft,published),and(status.eq.completed,departure_time.gte."${since}")`)
      .order('departure_time', { ascending: true })
      .limit(50);
    if (routesError) fail('Маршрут уншиж чадсангүй', routesError.message);
    const routes = readReply(z.array(routeRowSchema), routeRows, 'Маршрутууд').map(mapRouteRow);
    if (routes.length === 0) return { routes, bookings: [] };

    const { data: bookingRows, error: bookingError } = await db
      .from('bookings')
      .select(BOOKING_COLUMNS)
      .in('route_id', routes.map((route) => route.id))
      // Live requests, plus whatever finished inside the history window.
      .or(`status.in.(REQUESTED,ACCEPTED,IN_PROGRESS),updated_at.gte."${since}"`)
      .order('created_at', { ascending: true })
      .limit(300);
    if (bookingError) fail('Захиалга уншиж чадсангүй', bookingError.message);
    return { routes, bookings: readReply(z.array(bookingRowSchema), bookingRows, 'Захиалгууд').map(mapBookingRow) };
  },

  async createRoute(driverId, input) {
    const { data, error } = await client()
      .from('driver_routes')
      .insert({
        driver_id: driverId,
        origin: toEwkt(input.origin),
        destination: toEwkt(input.destination),
        route_polyline: input.path ? toLineEwkt(input.path) : null,
        departure_time: input.departureTime.toISOString(),
        is_recurring: input.isRecurring,
        total_seats: input.seats,
        available_seats: input.seats,
        max_detour_km: input.maxDetourKm,
        female_only: input.femaleOnly,
        status: 'published',
      })
      .select(ROUTE_COLUMNS)
      .single();
    if (error) fail('Маршрут нийтэлж чадсангүй', routeError(error));
    return mapRouteRow(readReply(routeRowSchema, data, 'Маршрут'));
  },

  async updateRoute(routeId, patch) {
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.status) update.status = patch.status;
    if (patch.availableSeats !== undefined) update.available_seats = patch.availableSeats;
    if (patch.totalSeats !== undefined) update.total_seats = patch.totalSeats;
    if (patch.maxDetourKm !== undefined) update.max_detour_km = patch.maxDetourKm;
    if (patch.femaleOnly !== undefined) update.female_only = patch.femaleOnly;
    if (patch.departureTime) update.departure_time = patch.departureTime.toISOString();
    if (patch.origin) update.origin = toEwkt(patch.origin);
    if (patch.destination) update.destination = toEwkt(patch.destination);
    if (patch.path) update.route_polyline = toLineEwkt(patch.path);
    // The road path through this run's riders; the database hides it from everyone else.
    if (patch.plannedPath !== undefined) update.planned_polyline = patch.plannedPath ? toLineEwkt(patch.plannedPath) : null;
    const { error } = await client().from('driver_routes').update(update).eq('id', routeId);
    if (error) fail('Маршрут шинэчилж чадсангүй', routeError(error));
  },

  async setBookingStatus(bookingId, status, reason) {
    // The database checks the transition, the deadline and the seats (bookings_guard).
    const { error } = await client().from('bookings').update(reason ? { status, cancel_reason: reason } : { status }).eq('id', bookingId);
    if (error) fail('Захиалгын төлөв өөрчилж чадсангүй', bookingErrors[error.message] ?? error.message);
  },

  async startRide(bookingId, pin) {
    const { data, error } = await client().rpc('start_ride', { p_booking_id: bookingId, p_pin: pin });
    if (error) fail('Код шалгаж чадсангүй', bookingErrors[error.message] ?? error.message);
    const result = readReply(startRideSchema, data, 'Код шалгах');
    return { ok: result.ok, attemptsLeft: result.attempts_left };
  },
};

/** Validates and maps one `bookings` row as PostgREST returns it. */
export function bookingFromRow(raw: unknown): RemoteBooking {
  return mapBookingRow(readReply(bookingRowSchema, raw, 'Захиалга'));
}
