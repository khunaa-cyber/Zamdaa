-- Driver-first rides. A driver publishes a route and drives it unchanged; a
-- passenger walks to a point on that route, rides, and gets off at a point
-- further along it, then walks the rest.
--
--  * driver_routes.route_polyline (already in the schema) now holds the road
--    path the driver app gets from Google Routes.
--  * request_ride accepts pickup and drop-off points only when both lie on that
--    path (within 120 m) in driving order. The booking's detour is 0 and its
--    shared distance is measured along the path by the server.
--  * Routes without a path keep the old detour check.

create or replace function public.request_ride(
  p_route_id uuid,
  p_pickup geography(point, 4326),
  p_dropoff geography(point, 4326),
  p_shared_km numeric default null
)
returns public.bookings
language plpgsql security definer set search_path = public as $$
declare
  c_ttl constant interval := interval '3 minutes';
  c_road_factor constant numeric := 1.3;
  -- How far from the road path a pickup or drop-off point may be (GPS and map taps are not exact).
  c_meet_tolerance_m constant numeric := 120;
  v_uid uuid := auth.uid();
  v_route public.driver_routes;
  v_gender text;
  v_detour_km numeric;
  v_shared_km numeric;
  v_from float8;
  v_to float8;
  v_booking public.bookings;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = 'P0001'; end if;

  perform public.expire_stale_requests();

  select * into v_route from public.driver_routes where id = p_route_id for update;
  if not found then raise exception 'Route not found' using errcode = 'P0001'; end if;
  if v_route.status <> 'published' then raise exception 'Route is not published' using errcode = 'P0001'; end if;
  if v_route.driver_id = v_uid then raise exception 'Own route' using errcode = 'P0001'; end if;
  if v_route.departure_time < now() - interval '5 minutes' then raise exception 'Route departed' using errcode = 'P0001'; end if;
  if v_route.available_seats < 1 then raise exception 'No available seats' using errcode = 'P0001'; end if;

  if v_route.female_only then
    select lower(coalesce(gender, '')) into v_gender from public.profiles where id = v_uid;
    if v_gender not in ('female', 'эм') then raise exception 'Women only route' using errcode = 'P0001'; end if;
  end if;

  if v_route.route_polyline is not null then
    -- Driver-first: the route never changes. The passenger walks to a point on
    -- the driver's road path and gets off at another one further along it.
    if st_distance(v_route.route_polyline::geography, p_pickup) > c_meet_tolerance_m
       or st_distance(v_route.route_polyline::geography, p_dropoff) > c_meet_tolerance_m then
      raise exception 'Not on route' using errcode = 'P0001';
    end if;
    v_from := st_linelocatepoint(v_route.route_polyline, p_pickup::geometry);
    v_to := st_linelocatepoint(v_route.route_polyline, p_dropoff::geometry);
    if v_to <= v_from then raise exception 'Wrong direction' using errcode = 'P0001'; end if;
    v_detour_km := 0;
    v_shared_km := round((st_length(v_route.route_polyline::geography) * (v_to - v_from) / 1000)::numeric, 2);
  else
    -- Routes saved before route_polyline was filled: extra road distance the
    -- driver travels, origin → pickup → dropoff → destination.
    v_detour_km := greatest(0,
        st_distance(v_route.origin, p_pickup) + st_distance(p_pickup, p_dropoff)
      + st_distance(p_dropoff, v_route.destination) - st_distance(v_route.origin, v_route.destination)
    ) / 1000 * c_road_factor;
    if v_detour_km > v_route.max_detour_km then raise exception 'Route too far' using errcode = 'P0001'; end if;
    v_shared_km := coalesce(p_shared_km, round((st_distance(p_pickup, p_dropoff) / 1000 * c_road_factor)::numeric, 2));
  end if;

  if exists (select 1 from public.bookings where passenger_id = v_uid and status in ('REQUESTED', 'ACCEPTED', 'IN_PROGRESS')) then
    raise exception 'Active booking exists' using errcode = 'P0001';
  end if;

  perform set_config('zamdaa.trusted', 'on', true);
  insert into public.bookings(route_id, passenger_id, pickup, dropoff, shared_km, detour_km, pin_code, expires_at)
  values (
    p_route_id, v_uid, p_pickup, p_dropoff,
    v_shared_km,
    round(v_detour_km, 2),
    lpad((1000 + floor(random() * 9000))::integer::text, 4, '0'),
    least(now() + c_ttl, greatest(v_route.departure_time, now() + interval '1 minute'))
  )
  returning * into v_booking;
  perform set_config('zamdaa.trusted', 'off', true);

  return v_booking;
exception
  when unique_violation then raise exception 'Active booking exists' using errcode = 'P0001';
end;
$$;
