-- Rules that only the app enforced until now:
--
--  * Only a user with a registered car may publish a route.
--  * The driver no longer sees the boarding code. start_ride() checks it, counts
--    wrong codes, and is the only way to move a booking to IN_PROGRESS.
--  * Trigger and maintenance functions cannot be called through the API.
--  * Drivers' GPS points are readable only by passengers of that same route, and
--    only during an accepted or started ride.

-- ---------------------------------------------------------------------------
-- Publishing routes
-- ---------------------------------------------------------------------------

drop policy if exists "routes driver insert" on public.driver_routes;
create policy "routes driver insert" on public.driver_routes for insert to authenticated with check (
  driver_id = (select auth.uid()) and exists (
    select 1 from public.driver_kyc k
    where k.user_id = (select auth.uid())
      and btrim(coalesce(k.vehicle_plate, '')) <> '' and btrim(coalesce(k.vehicle_model, '')) <> ''
  )
);

-- Closing or pausing a route stays possible without a registered car.
drop policy if exists "routes driver update" on public.driver_routes;
create policy "routes driver update" on public.driver_routes for update to authenticated
  using (driver_id = (select auth.uid()))
  with check (
    driver_id = (select auth.uid()) and (status <> 'published' or exists (
      select 1 from public.driver_kyc k
      where k.user_id = (select auth.uid())
        and btrim(coalesce(k.vehicle_plate, '')) <> '' and btrim(coalesce(k.vehicle_model, '')) <> ''
    ))
  );

-- ---------------------------------------------------------------------------
-- Boarding code
-- ---------------------------------------------------------------------------

alter table public.bookings
  add column if not exists pin_attempts smallint not null default 0;

-- Column privileges hide pin_code from both sides; the passenger reads their own
-- through my_boarding_code(). New columns stay private until granted here.
revoke all on public.bookings from anon, authenticated;
grant select (id, route_id, passenger_id, pickup, dropoff, shared_km, detour_km, status, wait_fee, final_price,
              created_at, updated_at, expires_at, responded_at) on public.bookings to authenticated;
grant update (status, updated_at) on public.bookings to authenticated;

/** The code the passenger tells the driver. Null for anyone but that passenger. */
create or replace function public.my_boarding_code(p_booking_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select pin_code from public.bookings
  where id = p_booking_id and passenger_id = auth.uid() and status in ('REQUESTED', 'ACCEPTED', 'IN_PROGRESS');
$$;

/**
 * The driver enters the passenger's code; the right one starts the ride.
 * A wrong code is returned, not raised: an exception would undo the attempt count.
 */
create or replace function public.start_ride(p_booking_id uuid, p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  -- Keep equal to MAX_PIN_ATTEMPTS in src/features/driver/logic.ts.
  c_max_attempts constant integer := 5;
  v_uid uuid := auth.uid();
  v_booking public.bookings;
  v_ok boolean;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = 'P0001'; end if;

  select b.* into v_booking from public.bookings b
  join public.driver_routes r on r.id = b.route_id
  where b.id = p_booking_id and r.driver_id = v_uid
  for update of b;
  if not found then raise exception 'Not a participant' using errcode = 'P0001'; end if;
  if v_booking.status not in ('ACCEPTED', 'IN_PROGRESS') then
    raise exception 'Invalid booking transition' using errcode = 'P0001';
  end if;

  if v_booking.pin_attempts >= c_max_attempts then
    return jsonb_build_object('ok', false, 'attempts_left', 0);
  end if;

  v_ok := coalesce(v_booking.pin_code = p_pin, false);

  perform set_config('zamdaa.trusted', 'on', true);
  if not v_ok then
    v_booking.pin_attempts := v_booking.pin_attempts + 1;
    update public.bookings set pin_attempts = v_booking.pin_attempts where id = p_booking_id;
  elsif v_booking.status = 'ACCEPTED' then
    -- Already IN_PROGRESS means the first answer got lost on the way: just repeat it.
    update public.bookings set status = 'IN_PROGRESS', updated_at = now() where id = p_booking_id;
  end if;
  perform set_config('zamdaa.trusted', 'off', true);

  return jsonb_build_object('ok', v_ok, 'attempts_left', c_max_attempts - v_booking.pin_attempts);
end;
$$;

create or replace function public.bookings_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_route public.driver_routes;
  v_is_driver boolean;
  v_is_passenger boolean;
begin
  -- Service role, cron, SQL editor and this file's own functions: no checks.
  if v_uid is null or current_setting('zamdaa.trusted', true) = 'on' then return new; end if;

  if tg_op = 'INSERT' then
    raise exception 'Use request_ride' using errcode = 'P0001';
  end if;

  -- Lock the route first so two accepts cannot take the same last seat.
  select * into v_route from public.driver_routes where id = old.route_id for update;
  v_is_driver := v_route.driver_id = v_uid;
  v_is_passenger := old.passenger_id = v_uid;

  if new.route_id <> old.route_id or new.passenger_id <> old.passenger_id
     or not (new.pickup::text = old.pickup::text) or not (new.dropoff::text = old.dropoff::text)
     or new.pin_code is distinct from old.pin_code or new.expires_at is distinct from old.expires_at
     or new.shared_km is distinct from old.shared_km or new.detour_km is distinct from old.detour_km
     or new.final_price is distinct from old.final_price or new.wait_fee is distinct from old.wait_fee then
    raise exception 'Booking details are read-only' using errcode = 'P0001';
  end if;

  if new.status = old.status then return new; end if;

  -- An unanswered request past its time can only expire (or be cancelled by its passenger).
  if old.status = 'REQUESTED' and old.expires_at is not null and old.expires_at <= now()
     and new.status not in ('EXPIRED', 'CANCELLED') then
    raise exception 'Request expired' using errcode = 'P0001';
  end if;

  if v_is_passenger and not v_is_driver then
    if not (old.status in ('REQUESTED', 'ACCEPTED') and new.status = 'CANCELLED')
       and not (old.status = 'REQUESTED' and new.status = 'EXPIRED' and old.expires_at <= now()) then
      raise exception 'Invalid booking transition' using errcode = 'P0001';
    end if;
  elsif v_is_driver then
    if not (
      (old.status = 'REQUESTED' and new.status in ('ACCEPTED', 'REJECTED', 'CANCELLED', 'EXPIRED'))
      or (old.status = 'ACCEPTED' and new.status = 'CANCELLED') -- IN_PROGRESS only through start_ride
      or (old.status = 'IN_PROGRESS' and new.status in ('COMPLETED', 'CANCELLED'))
    ) then
      raise exception 'Invalid booking transition' using errcode = 'P0001';
    end if;
    if new.status = 'ACCEPTED' then
      if v_route.status <> 'published' and v_route.status <> 'draft' then
        raise exception 'Route is not published' using errcode = 'P0001';
      end if;
      if v_route.total_seats - public.route_seats_held(v_route.id, v_route.is_recurring) < 1 then
        raise exception 'No available seats' using errcode = 'P0001';
      end if;
    end if;
  else
    raise exception 'Not a participant' using errcode = 'P0001';
  end if;

  if old.status = 'REQUESTED' then new.responded_at := now(); end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Functions callable through the API
-- ---------------------------------------------------------------------------

-- Triggers keep working: firing one does not need EXECUTE.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.bookings_guard() from public, anon, authenticated;
revoke execute on function public.bookings_after_status() from public, anon, authenticated;
revoke execute on function public.driver_routes_recount_seats() from public, anon, authenticated;
revoke execute on function public.cleanup_expired_gps() from public, anon, authenticated;

-- Signed-in users only.
revoke execute on function public.expire_stale_requests() from public, anon;
revoke execute on function public.request_ride(uuid, geography(point, 4326), geography(point, 4326), numeric) from public, anon;
revoke execute on function public.my_boarding_code(uuid) from public, anon;
revoke execute on function public.start_ride(uuid, text) from public, anon;
grant execute on function public.expire_stale_requests() to authenticated;
grant execute on function public.request_ride(uuid, geography(point, 4326), geography(point, 4326), numeric) to authenticated;
grant execute on function public.my_boarding_code(uuid) to authenticated;
grant execute on function public.start_ride(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- GPS
-- ---------------------------------------------------------------------------

-- The old policy compared the booking's route with itself instead of with the GPS
-- row, so anyone with a single booking could read every driver's locations.
drop policy if exists "gps route participant read" on public.gps_locations;
create policy "gps route participant read" on public.gps_locations for select to authenticated using (
  user_id = (select auth.uid()) or exists (
    select 1 from public.bookings b
    where b.route_id = gps_locations.route_id
      and b.passenger_id = (select auth.uid())
      and b.status in ('ACCEPTED', 'IN_PROGRESS')
  )
);
