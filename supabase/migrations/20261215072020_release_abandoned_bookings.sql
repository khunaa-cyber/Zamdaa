-- An accepted or started ride that nobody finishes kept its seat and blocked the
-- passenger from booking again ("Active booking exists"), with no way out.
--
-- expire_stale_requests() now also cancels rides left untouched for 12 hours after
-- both their last change and the route's departure. They become CANCELLED, not
-- COMPLETED, so nobody is charged or paid for a ride that was never confirmed.

/** Expires unanswered requests and cancels abandoned rides. Safe for anyone to call. */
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

  update public.bookings b set status = 'CANCELLED', updated_at = now()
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
  elsif new.status = 'CANCELLED' and auth.uid() = new.passenger_id
        -- Cleaning up an abandoned ride is not the passenger cancelling it.
        and current_setting('zamdaa.trusted', true) is distinct from 'on' then
    insert into public.notifications(recipient_id, title, body, payload)
    values (v_driver, 'Зорчигч цуцаллаа', 'Зорчигч захиалгаа цуцаллаа.', jsonb_build_object('type', 'booking_cancelled', 'booking_id', new.id));
  end if;
  return null;
end;
$$;

-- Release the rides that are already stuck.
select public.expire_stale_requests();
