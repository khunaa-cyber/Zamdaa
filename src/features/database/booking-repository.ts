import { z } from 'zod';

import type { GeoPoint } from '@/features/maps/types';
import { BOOKING_STATUSES, toEwkt, type BookingStatus } from './driver-repository';
import { decodePostgisPoint } from './postgis';
import { expireStaleRequests } from './realtime';
import { supabase } from './supabase';
import { readReply } from './read';

/**
 * Passenger-side reads and writes. A request is created by the `request_ride`
 * database function, which checks the route, detour, women-only rule and seats,
 * and sets the boarding code and the driver's answer deadline. The seat itself
 * is taken only when the driver accepts.
 */

/** Who ended a CANCELLED booking; 'abandoned' means the server closed an unfinished ride. */
const CANCEL_REASONS = ['passenger', 'driver', 'no_show', 'abandoned'] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

const numeric = z.union([z.number(), z.string()]).transform(Number).pipe(z.number().finite());
const driverSchema = z.object({ full_name: z.string().nullable(), rating_avg: numeric, is_verified: z.boolean() });
const routeSchema = z.object({
  origin: z.string(),
  destination: z.string(),
  departure_time: z.string(),
  total_seats: z.number().int(),
  available_seats: z.number().int(),
  profiles: driverSchema.nullable(),
});
const bookingSchema = z.object({
  id: z.string(),
  route_id: z.string(),
  pickup: z.string(),
  dropoff: z.string(),
  shared_km: numeric.nullable(),
  detour_km: numeric.nullable(),
  status: z.enum(BOOKING_STATUSES),
  // Set by the database when the passenger is dropped off (settle_completed_fares migration).
  final_price: z.number().int().nullable().optional(),
  created_at: z.string(),
  updated_at: z.string(),
  expires_at: z.string().nullable().optional(),
  cancel_reason: z.enum(CANCEL_REASONS).nullable().optional(),
  driver_routes: routeSchema.nullable(),
});

export type BookedRoute = {
  driverName: string;
  driverRating: number;
  driverVerified: boolean;
  departureTime: string;
  /** Seats already taken, this passenger included. */
  seatsTaken: number;
};

const vehicleSchema = z.object({ vehicle_model: z.string().nullable(), vehicle_plate: z.string().nullable() });
export type RideVehicle = { model: string; plate: string };

export type PassengerBooking = {
  id: string;
  routeId: string;
  pickup: GeoPoint | null;
  dropoff: GeoPoint | null;
  sharedKm: number | null;
  detourKm: number;
  /** The boarding code; null once the booking is closed. */
  pin: string | null;
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
  /** Until when the driver can answer a REQUESTED booking. */
  expiresAt: string | null;
  /** Null on open bookings and on those cancelled before the reason was recorded. */
  cancelReason: CancelReason | null;
  /** The driver's car, only between the driver's yes and the drop-off. */
  vehicle: RideVehicle | null;
  /** The fare the database settled at drop-off; null before that or on older rows. */
  finalPriceMnt: number | null;
  /** Null once the driver closes the route: RLS then hides it from passengers. */
  route: BookedRoute | null;
};

export type NewBooking = { routeId: string; pickup: GeoPoint; dropoff: GeoPoint; sharedKm: number };

const COLUMNS = `id, route_id, pickup, dropoff, shared_km, detour_km, status, final_price, created_at, updated_at, expires_at, cancel_reason,
  driver_routes(origin, destination, departure_time, total_seats, available_seats, profiles!driver_routes_driver_id_fkey(full_name, rating_avg, is_verified))`;
const ACTIVE: BookingStatus[] = ['REQUESTED', 'ACCEPTED', 'IN_PROGRESS'];
/** Keep equal to c_abandoned_after in the expire_stale_requests() migration. */
const ABANDONED_AFTER_MS = 12 * 3600_000;

export function passengerBookingFromRow(raw: unknown, pin: string | null = null, vehicle: RideVehicle | null = null): PassengerBooking {
  const row = readReply(bookingSchema, raw, 'Захиалга');
  const route = row.driver_routes;
  return {
    id: row.id,
    routeId: row.route_id,
    pickup: decodePostgisPoint(row.pickup),
    dropoff: decodePostgisPoint(row.dropoff),
    sharedKm: row.shared_km,
    detourKm: row.detour_km ?? 0,
    pin,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at ?? null,
    cancelReason: row.cancel_reason ?? null,
    vehicle,
    finalPriceMnt: row.final_price ?? null,
    route: route && {
      driverName: route.profiles?.full_name?.trim() || 'Жолооч',
      driverRating: route.profiles?.rating_avg ?? 0,
      driverVerified: route.profiles?.is_verified ?? false,
      departureTime: route.departure_time,
      seatsTaken: Math.max(1, route.total_seats - route.available_seats),
    },
  };
}

function client() {
  if (!supabase) throw new Error('Сервертэй холбогдох тохиргоо дутуу байна.');
  return supabase;
}

const reserveErrors: Record<string, string> = {
  'No available seats': 'Сул суудал дууссан байна. Өөр жолооч сонгоно уу.',
  'Route is not published': 'Жолооч саналаа хаасан байна. Өөр жолооч сонгоно уу.',
  'Route not found': 'Жолооч саналаа хаасан байна. Өөр жолооч сонгоно уу.',
  'Authentication required': 'Захиалахын тулд нэвтэрнэ үү.',
  'Route departed': 'Энэ жолооч аль хэдийн хөдөлсөн байна. Өөр жолооч сонгоно уу.',
  'Driver not approved': 'Энэ жолоочийн баримт баталгаажаагүй байна. Өөр жолооч сонгоно уу.',
  'Own route': 'Өөрийн нийтэлсэн чиглэлд захиалга өгөх боломжгүй.',
  'Women only route': 'Энэ чиглэл зөвхөн эмэгтэй зорчигчдод зориулагдсан.',
  'Route too far': 'Таны авах/буух цэг жолоочийн чиглэлээс хэт хол байна.',
  'Not on route': 'Авах, буух цэг жолоочийн замаас хэт хол байна. Зам дээрх цэгт алхаж очно уу.',
  'Wrong direction': 'Энэ жолооч эсрэг чиглэлд явж байна.',
  'Active booking exists': 'Танд идэвхтэй захиалга байна. Шинээр захиалахын өмнө түүнийгээ дуусгах эсвэл цуцлана уу.',
};

export function rideVehicleFromRows(raw: unknown): RideVehicle | null {
  const [row] = readReply(z.array(vehicleSchema), raw, 'Машины мэдээлэл');
  const plate = row?.vehicle_plate?.trim();
  return plate ? { model: row.vehicle_model?.trim() ?? '', plate } : null;
}

/** A missing car must not hide the ride itself, so a failure reads as "unknown". */
async function fetchRideVehicle(bookingId: string): Promise<RideVehicle | null> {
  const { data, error } = await client().rpc('my_ride_vehicle', { p_booking_id: bookingId });
  return error ? null : rideVehicleFromRows(data);
}

/** Adds the boarding code and the car, which only this passenger may read and only through functions. */
async function withRideDetails(raw: unknown): Promise<PassengerBooking> {
  const booking = passengerBookingFromRow(raw);
  if (!ACTIVE.includes(booking.status)) return booking;
  const [{ data, error }, vehicle] = await Promise.all([
    client().rpc('my_boarding_code', { p_booking_id: booking.id }),
    booking.status === 'REQUESTED' ? null : fetchRideVehicle(booking.id),
  ]);
  if (error) throw new Error(`Суух кодыг уншиж чадсангүй: ${error.message}`);
  return passengerBookingFromRow(raw, readReply(z.string().nullable(), data, 'Суух код'), vehicle);
}

export async function fetchBooking(id: string): Promise<PassengerBooking> {
  const { data, error } = await client().from('bookings').select(COLUMNS).eq('id', id).maybeSingle();
  if (error) throw new Error(`Захиалга уншиж чадсангүй: ${error.message}`);
  if (!data) throw new Error('Захиалга олдсонгүй.');
  return withRideDetails(data);
}

/**
 * True when the server is due to close this booking: nobody answered, or the
 * ride was left unfinished. Only a hint for asking the server, which decides by
 * the run the booking was made for (bookings.run_departure).
 */
export function isStale(booking: PassengerBooking, now = Date.now()): boolean {
  if (booking.status === 'REQUESTED') return booking.expiresAt !== null && Date.parse(booking.expiresAt) <= now;
  if (booking.status !== 'ACCEPTED' && booking.status !== 'IN_PROGRESS') return false;
  const departure = booking.route ? Date.parse(booking.route.departureTime) : 0;
  return Math.max(Date.parse(booking.updatedAt), departure) + ABANDONED_AFTER_MS <= now;
}

async function readActiveBooking(passengerId: string): Promise<PassengerBooking | null> {
  const { data, error } = await client()
    .from('bookings')
    .select(COLUMNS)
    .eq('passenger_id', passengerId)
    .in('status', ACTIVE)
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) throw new Error(`Захиалга уншиж чадсангүй: ${error.message}`);
  return data.length ? withRideDetails(data[0]) : null;
}

/**
 * The passenger's unfinished booking, so it survives an app restart. A stale one
 * is closed by the server first: hiding it here would leave the passenger unable
 * to book, because `request_ride` still counts it.
 */
export async function fetchActiveBooking(passengerId: string): Promise<PassengerBooking | null> {
  const booking = await readActiveBooking(passengerId);
  if (!booking || !isStale(booking)) return booking;
  await expireStaleRequests().catch(() => undefined);
  return readActiveBooking(passengerId);
}

/**
 * The booking the home screen talks about: the unfinished one, or else the
 * latest request that ended within `endedWithinMs` (declined, unanswered or
 * cancelled), so the passenger sees what happened and can search again.
 */
export async function fetchHomeBooking(passengerId: string, endedWithinMs: number, now = Date.now()): Promise<PassengerBooking | null> {
  const active = await fetchActiveBooking(passengerId);
  if (active) return active;
  const { data, error } = await client()
    .from('bookings')
    .select(COLUMNS)
    .eq('passenger_id', passengerId)
    .in('status', ['REJECTED', 'EXPIRED', 'CANCELLED'])
    .gte('updated_at', new Date(now - endedWithinMs).toISOString())
    .order('updated_at', { ascending: false })
    .limit(1);
  if (error) throw new Error(`Захиалга уншиж чадсангүй: ${error.message}`);
  return data.length ? passengerBookingFromRow(data[0]) : null;
}

export async function fetchFinishedBookings(passengerId: string): Promise<PassengerBooking[]> {
  const { data, error } = await client()
    .from('bookings')
    .select(COLUMNS)
    .eq('passenger_id', passengerId)
    .in('status', ['COMPLETED', 'CANCELLED'])
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(`Аяллын түүх уншиж чадсангүй: ${error.message}`);
  return data.map((row) => passengerBookingFromRow(row));
}

/** Cancels while the passenger has not boarded. Returns false when it was too late. */
export async function cancelBooking(id: string): Promise<boolean> {
  const { data, error } = await client()
    .from('bookings')
    .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
    .eq('id', id)
    .in('status', ['REQUESTED', 'ACCEPTED'])
    .select('id');
  if (error) throw new Error(`Захиалга цуцалж чадсангүй: ${error.message}`);
  return data.length > 0;
}

/** Sends the ride request to the route's driver; returns the new booking id. */
export async function createBooking(input: NewBooking): Promise<string> {
  const { data, error } = await client().rpc('request_ride', {
    p_route_id: input.routeId,
    p_pickup: toEwkt(input.pickup),
    p_dropoff: toEwkt(input.dropoff),
    p_shared_km: input.sharedKm,
  });
  if (error) throw new Error(reserveErrors[error.message] ?? `Захиалга үүсгэж чадсангүй: ${error.message}`);
  const { id } = readReply(z.object({ id: z.string() }), Array.isArray(data) ? data[0] : data, 'Захиалга');
  return id;
}
