-- Passenger → driver request flow, enforced by the database.
--
--  * A request no longer takes a seat. The seat is taken when the driver accepts,
--    so unanswered or declined requests never block other passengers.
--  * available_seats is always recomputed from the bookings that hold a seat;
--    no client writes it any more.
--  * Every status change is checked here: who may make it and from which state.
--  * A request expires after REQUEST_TTL if the driver does not answer.
--  * Detour, women-only and "one active booking per passenger" are checked on the
--    server instead of trusting the app.
--  * Both sides get a notification row, and bookings are published to Realtime.

alter table public.bookings
  add column if not exists expires_at timestamptz,
  add column if not exists responded_at timestamptz;

create index if not exists bookings_route_status_idx on public.bookings(route_id, status);
create index if not exists bookings_pending_expiry_idx on public.bookings(expires_at) where status = 'REQUESTED';

-- One unfinished booking per passenger, even when two taps race.
create unique index if not exists bookings_one_active_per_passenger
  on public.bookings(passenger_id)
  where status in ('REQUESTED', 'ACCEPTED', 'IN_PROGRESS');

-- ---------------------------------------------------------------------------
-- Seats
-- ---------------------------------------------------------------------------

/** Seats held on a route: accepted and riding passengers, and finished riders of a one-off trip. */
create or replace function public.route_seats_held(p_route_id uuid, p_is_recurring boolean)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::integer from public.bookings b
  where b.route_id = p_route_id
    and (b.status in ('ACCEPTED', 'IN_PROGRESS') or (b.status = 'COMPLETED' and not p_is_recurring));
$$;

create or replace function public.driver_routes_recount_seats()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_held integer := public.route_seats_held(new.id, new.is_recurring);
begin
  if new.total_seats < v_held then
    raise exception 'Seats below booked' using errcode = 'P0001';
  end if;
  new.available_seats := new.total_seats - v_held;
  return new;
end;
$$;

drop trigger if exists driver_routes_recount_seats on public.driver_routes;
create trigger driver_routes_recount_seats
  before insert or update on public.driver_routes
  for each row execute procedure public.driver_routes_recount_seats();

-- ---------------------------------------------------------------------------
-- Status changes
-- ---------------------------------------------------------------------------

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
      or (old.status = 'ACCEPTED' and new.status in ('IN_PROGRESS', 'CANCELLED'))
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

drop trigger if exists bookings_guard on public.bookings;
create trigger bookings_guard
  before insert or update on public.bookings
  for each row execute procedure public.bookings_guard();

/** After a status change: recount the route's seats and tell the other side. */
create or replace function public.bookings_after_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_driver uuid;
begin
  if tg_op = 'UPDATE' and new.status = old.status then return null; end if;

  update public.driver_routes set updated_at = now() where id = new.route_id returning driver_id into v_driver;

  if tg_op = 'INSERT' then
    insert into public.notifications(recipient_id, title, body, payload)
    values (v_driver, 'Шинэ хүсэлт', 'Зорчигч таны чиглэлд суух хүсэлт илгээлээ.',
            jsonb_build_object('type', 'ride_request', 'booking_id', new.id, 'route_id', new.route_id, 'expires_at', new.expires_at));
  elsif new.status = 'ACCEPTED' then
    insert into public.notifications(recipient_id, title, body, payload)
    values (new.passenger_id, 'Жолооч зөвшөөрлөө', 'Авах цэг дээрээ очоорой.', jsonb_build_object('type', 'booking_accepted', 'booking_id', new.id));
  elsif new.status = 'REJECTED' then
    insert into public.notifications(recipient_id, title, body, payload)
    values (new.passenger_id, 'Жолооч татгалзлаа', 'Өөр такси сонгоно уу.', jsonb_build_object('type', 'booking_rejected', 'booking_id', new.id));
  elsif new.status = 'EXPIRED' then
    insert into public.notifications(recipient_id, title, body, payload)
    values (new.passenger_id, 'Хариу ирсэнгүй', 'Жолооч хугацаандаа хариулсангүй. Өөр такси сонгоно уу.', jsonb_build_object('type', 'booking_expired', 'booking_id', new.id));
  elsif new.status = 'CANCELLED' and auth.uid() = new.passenger_id then
    insert into public.notifications(recipient_id, title, body, payload)
    values (v_driver, 'Зорчигч цуцаллаа', 'Зорчигч захиалгаа цуцаллаа.', jsonb_build_object('type', 'booking_cancelled', 'booking_id', new.id));
  end if;
  return null;
end;
$$;

drop trigger if exists bookings_after_status on public.bookings;
create trigger bookings_after_status
  after insert or update of status on public.bookings
  for each row execute procedure public.bookings_after_status();

-- ---------------------------------------------------------------------------
-- Requests
-- ---------------------------------------------------------------------------

/** Marks unanswered requests past their time as EXPIRED. Safe for anyone to call. */
create or replace function public.expire_stale_requests()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_count integer;
begin
  perform set_config('zamdaa.trusted', 'on', true);
  update public.bookings set status = 'EXPIRED', updated_at = now()
  where status = 'REQUESTED' and expires_at is not null and expires_at <= now();
  get diagnostics v_count = row_count;
  perform set_config('zamdaa.trusted', 'off', true);
  return v_count;
end;
$$;

/**
 * A passenger asks to ride along a published route. Checks everything the app
 * used to check on its own and returns the new booking (status REQUESTED).
 */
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
  v_uid uuid := auth.uid();
  v_route public.driver_routes;
  v_gender text;
  v_detour_km numeric;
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

  -- Extra road distance the driver travels: origin → pickup → dropoff → destination.
  v_detour_km := greatest(0,
      st_distance(v_route.origin, p_pickup) + st_distance(p_pickup, p_dropoff)
    + st_distance(p_dropoff, v_route.destination) - st_distance(v_route.origin, v_route.destination)
  ) / 1000 * c_road_factor;
  if v_detour_km > v_route.max_detour_km then raise exception 'Route too far' using errcode = 'P0001'; end if;

  if exists (select 1 from public.bookings where passenger_id = v_uid and status in ('REQUESTED', 'ACCEPTED', 'IN_PROGRESS')) then
    raise exception 'Active booking exists' using errcode = 'P0001';
  end if;

  perform set_config('zamdaa.trusted', 'on', true);
  insert into public.bookings(route_id, passenger_id, pickup, dropoff, shared_km, detour_km, pin_code, expires_at)
  values (
    p_route_id, v_uid, p_pickup, p_dropoff,
    coalesce(p_shared_km, round((st_distance(p_pickup, p_dropoff) / 1000 * c_road_factor)::numeric, 2)),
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

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

-- Bookings are created only through request_ride; reserve_seat took a seat per request.
drop policy if exists "bookings passenger insert" on public.bookings;
drop function if exists public.reserve_seat(uuid, geography(point, 4326), geography(point, 4326));

grant execute on function public.request_ride(uuid, geography(point, 4326), geography(point, 4326), numeric) to authenticated;
grant execute on function public.expire_stale_requests() to authenticated;
revoke execute on function public.route_seats_held(uuid, boolean) from public, anon, authenticated;

-- Existing rows: give unanswered requests a deadline and fix seat counts.
update public.bookings set expires_at = now() + interval '3 minutes' where status = 'REQUESTED' and expires_at is null;
update public.driver_routes set updated_at = updated_at;

-- Live updates for both apps (Realtime respects the RLS policies above).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'bookings') then
    alter publication supabase_realtime add table public.bookings;
  end if;
end;
$$;
