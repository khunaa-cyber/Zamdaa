import { z } from 'zod';

import type { DriverSummary } from '@/features/drivers/types';
import { decodePostgisPoint, distanceBetweenPointsKm } from './postgis';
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
  departure_time: z.string(),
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

function routeDistanceKm(originHex: string, destinationHex: string): number {
  const origin = decodePostgisPoint(originHex);
  const destination = decodePostgisPoint(destinationHex);
  if (!origin || !destination) return 1;
  return Math.max(0.1, distanceBetweenPointsKm(origin, destination));
}

export async function listPublishedDrivers(womenOnly: boolean): Promise<readonly DriverSummary[]> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error('Supabase тохиргоо дутуу байна.');
  }

  let query = supabase
    .from('driver_routes')
    .select(`
      id,
      driver_id,
      origin,
      destination,
      departure_time,
      available_seats,
      max_detour_km,
      female_only,
      profiles!driver_routes_driver_id_fkey(full_name, rating_avg, is_verified)
    `)
    .eq('status', 'published')
    .gt('available_seats', 0)
    .order('departure_time', { ascending: true })
    .limit(20);

  if (womenOnly) query = query.eq('female_only', true);

  const { data, error } = await query;
  if (error) {
    throw new Error(`Supabase-аас маршрут уншиж чадсангүй: ${error.message}`);
  }

  const parsed = routeListSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error('Supabase маршрутын өгөгдлийн бүтэц migration-тэй тохирохгүй байна.');
  }

  return parsed.data.map((route) => {
    const profile = routeProfile(route.profiles);
    return {
      id: route.id,
      name: profile?.full_name?.trim() || 'Жолооч',
      rating: profile?.rating_avg ?? 0,
      vehicle: 'Supabase-д бүртгэлтэй тээврийн хэрэгсэл',
      plateNumber: '—',
      availableSeats: route.available_seats,
      arrivalMinutes: minutesUntil(route.departure_time),
      sharedDistanceKm: routeDistanceKm(route.origin, route.destination),
      additionalDetourKm: route.max_detour_km,
      completedTrips: 0,
      verified: profile?.is_verified ?? false,
    } satisfies DriverSummary;
  });
}
