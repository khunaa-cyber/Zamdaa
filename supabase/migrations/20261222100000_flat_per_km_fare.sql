-- Fares change (decided 2026-12-22): every passenger pays 800₮ for each km
-- they ride, however many others share the car, in whole tögrögs. A detour the
-- driver makes is not charged. The old cost-sharing cap (driver income no more
-- than the car's 500₮/km cost) is dropped.
--
-- Same rule as packages/domain/src/engines/pricing.ts (rideFare). The
-- signature stays, so bookings_settle_fare keeps working unchanged: detour
-- and rider count are accepted but no longer change the fare. The waiting fee
-- already on the booking is still added at drop-off.

create or replace function public.passenger_fare(p_shared_km numeric, p_detour_km numeric, p_passengers integer)
returns integer language sql immutable as $$
  select round(800 * greatest(coalesce(p_shared_km, 0), 0))::integer;
$$;
