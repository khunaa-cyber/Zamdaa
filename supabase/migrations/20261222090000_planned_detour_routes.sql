-- Routes that may detour. Until now a passenger always walked to the driver's
-- published path (request_ride refused points more than 120 m from it). A
-- driver who allows a detour (max_detour_km > 0) can now also fetch a
-- passenger from further away:
--
--  * request_ride: within 120 m of route_polyline the passenger still walks
--    (detour 0). Further away the car drives out to the point and back, and
--    that out-and-back distance × 1.3 is the booking's detour_km. The route's
--    detours together (accepted and started rides plus this one) must stay
--    within max_detour_km. The fare already counts detour_km.
--  * Accepting a request checks the same budget again, since other requests
--    may have been accepted meanwhile.
--  * driver_routes.planned_polyline holds the road path the driver app plans
--    through its riders' stops. route_polyline stays the published path that
--    request_ride checks against. The planned path passes riders' own
--    addresses, so only the driver may write it and nobody reads it through
--    the API; it is cleared whenever the route moves to another run.

alter table public.driver_routes
  add column if not exists planned_polyline geometry(linestring, 4326);

-- Hide planned_polyline: replace the table-wide read grant with one that lists
-- every other column. New columns stay private until granted here.
revoke select on public.driver_routes from anon, authenticated;
grant select (id, driver_id, origin, destination, route_polyline, departure_time, is_recurring, total_seats,
              available_seats, max_detour_km, female_only, status, created_at, updated_at)
  on public.driver_routes to anon, authenticated;

-- A plan belongs to one run.
create or replace function public.driver_routes_clear_plan()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.departure_time is distinct from old.departure_time and new.planned_polyline is not distinct from old.planned_polyline then
    new.planned_polyline := null;
  end if;
  return new;
end;
$$;

revoke execute on function public.driver_routes_clear_plan() from public, anon, authenticated;

drop trigger if exists driver_routes_clear_plan on public.driver_routes;
create trigger driver_routes_clear_plan
  before update on public.driver_routes
  for each row execute procedure public.driver_routes_clear_plan();

/** Detour km already promised on a route: its accepted and started rides. */
create or replace function public.route_detour_used(p_route_id uuid, p_except uuid default null)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(detour_km), 0)
  from public.bookings
  where route_id = p_route_id and status in ('ACCEPTED', 'IN_PROGRESS') and id is distinct from p_except;
$$;

revoke execute on function public.route_detour_used(uuid, uuid) from public, anon, authenticated;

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
  v_pickup_off float8;
  v_dropoff_off float8;
  v_side_m float8;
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
    -- Driver-first: within 120 m the passenger walks to the path. Further away
    -- the car leaves the path at the nearest point, fetches them and comes back.
    v_pickup_off := st_distance(v_route.route_polyline::geography, p_pickup);
    v_dropoff_off := st_distance(v_route.route_polyline::geography, p_dropoff);
    v_side_m := (case when v_pickup_off > c_meet_tolerance_m then v_pickup_off else 0 end)
              + (case when v_dropoff_off > c_meet_tolerance_m then v_dropoff_off else 0 end);
    if v_side_m > 0 and v_route.max_detour_km <= 0 then
      raise exception 'Not on route' using errcode = 'P0001';
    end if;
    v_from := st_linelocatepoint(v_route.route_polyline, p_pickup::geometry);
    v_to := st_linelocatepoint(v_route.route_polyline, p_dropoff::geometry);
    if v_to <= v_from then raise exception 'Wrong direction' using errcode = 'P0001'; end if;
    v_detour_km := 2 * v_side_m / 1000 * c_road_factor;
    if v_detour_km > 0 and public.route_detour_used(v_route.id) + v_detour_km > v_route.max_detour_km then
      raise exception 'Route too far' using errcode = 'P0001';
    end if;
    -- Along the path, plus the legs to and from the passenger's own points.
    v_shared_km := round((st_length(v_route.route_polyline::geography) * (v_to - v_from) / 1000 + v_side_m / 1000 * c_road_factor)::numeric, 2);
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

revoke execute on function public.request_ride(uuid, geography(point, 4326), geography(point, 4326), numeric) from public, anon;
grant execute on function public.request_ride(uuid, geography(point, 4326), geography(point, 4326), numeric) to authenticated;

-- Accepting re-checks the detour budget: other requests may have been accepted
-- since this one was made. Runs before bookings_guard (alphabetical order).
create or replace function public.bookings_detour_budget()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_route public.driver_routes;
begin
  if new.status <> 'ACCEPTED' or old.status = 'ACCEPTED' or coalesce(new.detour_km, 0) <= 0 then return new; end if;
  select * into v_route from public.driver_routes where id = new.route_id for update;
  if public.route_detour_used(new.route_id, new.id) + new.detour_km > v_route.max_detour_km then
    raise exception 'Route too far' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.bookings_detour_budget() from public, anon, authenticated;

drop trigger if exists bookings_detour_budget on public.bookings;
create trigger bookings_detour_budget
  before update on public.bookings
  for each row execute procedure public.bookings_detour_budget();
