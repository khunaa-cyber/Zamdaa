-- An accepted ride nobody finished is closed 12 hours after its departure
-- (or its last change). The departure came from driver_routes, but a recurring
-- route now moves its departure_time on to the next run every day
-- (roll_recurring_routes), so a ride left open on a recurring route never got
-- old enough to close and kept its seat for good.
--
-- Each booking now remembers the departure of the run it was made for, in
-- bookings.run_departure, set once when the booking is created. Closing an
-- abandoned ride uses that time, so rolling the route forward no longer
-- keeps old rides open.

alter table public.bookings
  add column if not exists run_departure timestamptz;

-- Bookings made before this column existed: one-off routes keep their
-- departure; a recurring route's departure may already have moved on, so the
-- booking's own last change is the best guess for its run.
update public.bookings b
   set run_departure = case when r.is_recurring then least(r.departure_time, b.updated_at) else r.departure_time end
  from public.driver_routes r
 where r.id = b.route_id and b.run_departure is null;

-- Read-only for the apps, like the other booking details.
grant select (run_departure) on public.bookings to authenticated;

create or replace function public.bookings_run_departure()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    select departure_time into new.run_departure from public.driver_routes where id = new.route_id;
  else
    new.run_departure := old.run_departure;
  end if;
  return new;
end;
$$;

revoke execute on function public.bookings_run_departure() from public, anon, authenticated;

drop trigger if exists bookings_run_departure on public.bookings;
create trigger bookings_run_departure
  before insert or update on public.bookings
  for each row execute procedure public.bookings_run_departure();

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
    and greatest(b.updated_at, coalesce(b.run_departure, r.departure_time)) <= now() - c_abandoned_after;
  get diagnostics v_abandoned = row_count;

  perform set_config('zamdaa.trusted', 'off', true);
  return v_expired + v_abandoned;
end;
$$;

-- Rides already stuck open close now instead of at the next scheduled run.
select public.expire_stale_requests();
