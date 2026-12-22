import { z } from 'zod';

import type { DriverSummary } from '@/features/drivers/types';
import { decodePostgisPoint, decodeRoutePath, distanceBetweenPointsKm, routePathSchema } from './postgis';
import { isSupabaseConfigured, supabase } from './supabase';

const numericValueSchema = z.union([z.number(), z.string()]).transform((value, context) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    context.addIssue({ code: 'custom', message: 'Тоон утга буруу байна.' });
    return z.NEVER;
  }
  return parsed;
});

const profileSchema = z.object({
  full_name: z.string().nullable(),
  rating_avg: numericValueSchema,
  is_verified: z.boolean(),
});

const routeSchema = z.object({
  id: z.string().uuid(),
  driver_id: z.string().uuid(),
  origin: z.string(),
  destination: z.string(),
  route_polyline: routePathSchema,
  departure_time: z.string(),
  total_seats: z.number().int().positive(),
  available_seats: z.number().int().nonnegative(),
  max_detour_km: numericValueSchema,
  female_only: z.boolean(),
  profiles: z.union([profileSchema, z.array(profileSchema)]).nullable(),
});

const routeListSchema = z.array(routeSchema);

export type DriverDataSource = 'supabase' | 'demo';

export type DriverListResult = {
  drivers: readonly DriverSummary[];
  source: DriverDataSource;
};

function routeProfile(profiles: z.infer<typeof routeSchema>['profiles']) {
  return Array.isArray(profiles) ? profiles[0] ?? null : profiles;
}

function minutesUntil(departureTime: string): number {
  const difference = Math.ceil((Date.parse(departureTime) - Date.now()) / 60_000);
  return Number.isFinite(difference) ? Math.max(1, difference) : 1;
}


/** Open offers that have not departed yet; a driver never sees their own route. */
export async function listPublishedDrivers(womenOnly: boolean, userId: string | null = null): Promise<readonly DriverSummary[]> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error('Сервертэй холбогдох тохиргоо дутуу байна.');
  }

  let query = supabase
    .from('driver_routes')
    .select(`
      id,
      driver_id,
      origin,
      destination,
      route_polyline,
      departure_time,
      total_seats,
      available_seats,
      max_detour_km,
      female_only,
      profiles!driver_routes_driver_id_fkey(full_name, rating_avg, is_verified)
    `)
    .eq('status', 'published')
    .gt('available_seats', 0)
    .gt('departure_time', new Date().toISOString())
    .order('departure_time', { ascending: true })
    .limit(50);

  if (userId) query = query.neq('driver_id', userId);
  if (womenOnly) query = query.eq('female_only', true);

  const { data, error } = await query;
  if (error) {
    throw new Error(`Жолоочдын маршрут уншиж чадсангүй: ${error.message}`);
  }

  const parsed = routeListSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error('Жолоочдын маршрутыг уншиж чадсангүй. Аппаа шинэчлээд дахин оролдоно уу.');
  }

  return parsed.data.map((route) => {
    const profile = routeProfile(route.profiles);
    const origin = decodePostgisPoint(route.origin);
    const destination = decodePostgisPoint(route.destination);
    return {
      id: route.id,
      name: profile?.full_name?.trim() || 'Жолооч',
      rating: profile?.rating_avg ?? 0,
      vehicle: '',
      plateNumber: '',
      availableSeats: route.available_seats,
      arrivalMinutes: minutesUntil(route.departure_time),
      sharedDistanceKm: origin && destination ? Math.max(0.1, distanceBetweenPointsKm(origin, destination)) : 1,
      additionalDetourKm: route.max_detour_km,
      maxDetourKm: route.max_detour_km,
      completedTrips: 0,
      verified: profile?.is_verified ?? false,
      sharedBy: route.total_seats - route.available_seats + 1,
      route: origin && destination ? { origin, destination } : undefined,
      path: decodeRoutePath(route.route_polyline) ?? undefined,
      departureIso: route.departure_time,
    } satisfies DriverSummary;
  });
}
