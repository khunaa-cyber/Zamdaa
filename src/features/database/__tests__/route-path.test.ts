import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { mapRouteRow, routeRowSchema } from '../driver-repository';
import { decodeRoutePath } from '../postgis';
import { readReply } from '../read';

vi.mock('@/features/database/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));

// What PostgREST returns for a driver_routes row: geography as hex EWKB,
// the geometry route_polyline as GeoJSON (PostGIS casts geometry to json).
const row = {
  id: 'r-1',
  origin: '0101000020E6100000713D0AD7A3B85A40931804560EF54740',
  destination: '0101000020E6100000713D0AD7A3B85A40931804560EF54740',
  route_polyline: { type: 'LineString', crs: { type: 'name', properties: { name: 'EPSG:4326' } }, coordinates: [[106.885, 47.9145], [106.9016, 47.915]] },
  departure_time: '2026-12-23T07:30:00+08:00',
  is_recurring: true,
  total_seats: 3,
  available_seats: 3,
  max_detour_km: 0,
  female_only: false,
  status: 'published',
};

describe('route path from the database', () => {
  it('reads the GeoJSON line PostgREST sends', () => {
    const route = mapRouteRow(routeRowSchema.parse(row));
    expect(route.path).toEqual([{ latitude: 47.9145, longitude: 106.885 }, { latitude: 47.915, longitude: 106.9016 }]);
  });

  it('accepts a route saved without a path', () => {
    expect(mapRouteRow(routeRowSchema.parse({ ...row, route_polyline: null })).path).toBeNull();
  });

  it('still reads hex EWKB', () => {
    // LINESTRING(106.885 47.9145, 106.9016 47.915), little-endian with SRID.
    const hex = '0102000020E610000002000000713D0AD7A3B85A40931804560EF54740' + '9F3C2CD49ABA5A4085EB51B81EF54740';
    expect(decodeRoutePath(hex)?.length).toBe(2);
  });
});

describe('unreadable replies', () => {
  it('give a plain message instead of zod details', () => {
    expect(() => readReply(z.object({ id: z.string() }), { id: 5 }, 'Маршрут')).toThrow(/^Маршрут: серверийн хариуг уншиж чадсангүй/);
  });
});
