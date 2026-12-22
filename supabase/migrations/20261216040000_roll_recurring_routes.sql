-- A recurring route stored one departure time and kept it forever, so once that
-- morning passed the route vanished from passengers' lists and request_ride
-- answered "Route departed". Each published recurring route now moves on to its
-- next run (Monday–Friday, same local time in Ulaanbaatar) half an hour after it
-- leaves.

create or replace function public.next_recurring_departure(p_departure timestamptz, p_after timestamptz default now())
returns timestamptz language sql stable set search_path = public as $$
  select candidate
  from (
    select ((((p_after at time zone 'Asia/Ulaanbaatar')::date + day_offset) + (p_departure at time zone 'Asia/Ulaanbaatar')::time)
            at time zone 'Asia/Ulaanbaatar') as candidate,
           (((p_after at time zone 'Asia/Ulaanbaatar')::date + day_offset)) as local_day
    from generate_series(0, 7) as day_offset
  ) runs
  where extract(isodow from local_day) between 1 and 5 and candidate > p_after
  order by candidate
  limit 1;
$$;

create or replace function public.roll_recurring_routes()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_rolled integer;
begin
  update public.driver_routes
     set departure_time = public.next_recurring_departure(departure_time), updated_at = now()
   where is_recurring and status = 'published' and departure_time < now() - interval '30 minutes';
  get diagnostics v_rolled = row_count;
  return v_rolled;
end;
$$;

revoke execute on function public.roll_recurring_routes() from public, anon, authenticated;

-- Routes already stuck in the past move on right away.
select public.roll_recurring_routes();

select cron.schedule('roll-recurring-routes', '*/10 * * * *', 'select public.roll_recurring_routes()');
