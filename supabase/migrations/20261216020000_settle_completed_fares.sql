-- The fare a passenger owes is fixed by the database when the driver drops
-- them off, so trip history and driver earnings show one agreed amount
-- instead of each app re-estimating it.
--
-- Same rule as packages/domain/src/engines/pricing.ts (calculatePassengerFare):
--   fare = floor(min(600 × shared_km, 500 × (shared_km + detour) / (0.9 × n)) / 100) × 100
-- where n is everyone sharing that run of the route (riding or already dropped
-- off in the last 12 hours) and detour is their total detour. The waiting fee
-- already on the booking is added on top. The driver receives the fare minus
-- the 10% platform fee.

create or replace function public.passenger_fare(p_shared_km numeric, p_detour_km numeric, p_passengers integer)
returns integer language sql immutable as $$
  select (floor(least(
    600 * coalesce(p_shared_km, 0),
    500 * (coalesce(p_shared_km, 0) + coalesce(p_detour_km, 0)) / (0.9 * greatest(p_passengers, 1))
  ) / 100) * 100)::integer;
$$;

create or replace function public.bookings_settle_fare()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_riders integer;
  v_detour numeric;
begin
  if new.status <> 'COMPLETED' or old.status = 'COMPLETED' then return new; end if;

  select count(*) + 1, coalesce(sum(b.detour_km), 0) + coalesce(new.detour_km, 0)
    into v_riders, v_detour
  from public.bookings b
  where b.route_id = new.route_id
    and b.id <> new.id
    and (b.status = 'IN_PROGRESS' or (b.status = 'COMPLETED' and b.updated_at > now() - interval '12 hours'));

  -- Runs after bookings_guard (trigger names fire in alphabetical order), which
  -- keeps final_price read-only for the apps; only this trigger sets it.
  new.final_price := public.passenger_fare(new.shared_km, v_detour, v_riders) + coalesce(new.wait_fee, 0);
  return new;
end;
$$;

drop trigger if exists bookings_settle_fare on public.bookings;
create trigger bookings_settle_fare
  before update on public.bookings
  for each row execute procedure public.bookings_settle_fare();
