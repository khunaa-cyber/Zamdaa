-- After the driver accepts, the passenger needs to recognise the car, and has to
-- hear about it when the driver cancels.

-- ---------------------------------------------------------------------------
-- Car of an accepted ride
-- ---------------------------------------------------------------------------

/** Model and plate of the car, only for the passenger of an accepted or started ride. */
create or replace function public.my_ride_vehicle(p_booking_id uuid)
returns table (vehicle_model text, vehicle_plate text)
language sql stable security definer set search_path = public as $$
  select k.vehicle_model, k.vehicle_plate
  from public.bookings b
  join public.driver_routes r on r.id = b.route_id
  join public.driver_kyc k on k.user_id = r.driver_id
  where b.id = p_booking_id and b.passenger_id = auth.uid() and b.status in ('ACCEPTED', 'IN_PROGRESS');
$$;

revoke execute on function public.my_ride_vehicle(uuid) from public, anon;
grant execute on function public.my_ride_vehicle(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Who cancelled, and telling the other side
-- ---------------------------------------------------------------------------

-- Null on bookings cancelled before this migration.
alter table public.bookings
  add column if not exists cancel_reason text check (cancel_reason in ('passenger', 'driver', 'no_show', 'abandoned'));
grant select (cancel_reason), update (cancel_reason) on public.bookings to authenticated;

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

  if new.status = old.status then
    new.cancel_reason := old.cancel_reason;
    return new;
  end if;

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

  -- The only reason a client can choose is a no-show, and only the driver, for an accepted passenger.
  new.cancel_reason := case
    when new.status <> 'CANCELLED' then null
    when v_is_passenger and not v_is_driver then 'passenger'
    when old.status = 'ACCEPTED' and new.cancel_reason = 'no_show' then 'no_show'
    else 'driver'
  end;

  if old.status = 'REQUESTED' then new.responded_at := now(); end if;
  new.updated_at := now();
  return new;
end;
$$;

/** Expires unanswered requests and cancels abandoned rides. */
create or replace function public.expire_stale_requests()
returns integer language plpgsql security definer set search_path = public as $$
declare
  -- Keep equal to ABANDONED_AFTER_MS in src/features/database/booking-repository.ts.
  c_abandoned_after constant interval := interval '12 hours';
  v_expired integer;
  v_abandoned integer;
begin
  perform set_config('zamdaa.trusted', 'on', true);

  update public.bookings set status = 'EXPIRED', updated_at = now()
  where status = 'REQUESTED' and expires_at is not null and expires_at <= now();
  get diagnostics v_expired = row_count;

  update public.bookings b set status = 'CANCELLED', cancel_reason = 'abandoned', updated_at = now()
  from public.driver_routes r
  where r.id = b.route_id
    and b.status in ('ACCEPTED', 'IN_PROGRESS')
    and greatest(b.updated_at, r.departure_time) <= now() - c_abandoned_after;
  get diagnostics v_abandoned = row_count;

  perform set_config('zamdaa.trusted', 'off', true);
  return v_expired + v_abandoned;
end;
$$;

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
  elsif new.status = 'CANCELLED' and new.cancel_reason = 'passenger' then
    insert into public.notifications(recipient_id, title, body, payload)
    values (v_driver, 'Зорчигч цуцаллаа', 'Зорчигч захиалгаа цуцаллаа.', jsonb_build_object('type', 'booking_cancelled', 'booking_id', new.id));
  elsif new.status = 'CANCELLED' and new.cancel_reason = 'driver' then
    insert into public.notifications(recipient_id, title, body, payload)
    values (new.passenger_id, 'Жолооч цуцаллаа', 'Жолооч таны захиалгыг цуцаллаа. Өөр такси сонгоно уу.', jsonb_build_object('type', 'booking_cancelled', 'booking_id', new.id));
  elsif new.status = 'CANCELLED' and new.cancel_reason = 'no_show' then
    insert into public.notifications(recipient_id, title, body, payload)
    values (new.passenger_id, 'Ирээгүй гэж тэмдэглэлээ', 'Жолооч таныг авах цэгт ирээгүй гэж тэмдэглэж, захиалгыг хаалаа.', jsonb_build_object('type', 'booking_no_show', 'booking_id', new.id));
  -- 'abandoned': nobody cancelled it, so nobody is told that someone did.
  end if;
  return null;
end;
$$;
