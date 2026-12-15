-- A driver registers their car before opening the driver section: model and plate
-- already live in driver_kyc, the number of passenger seats did not.
alter table public.driver_kyc
  add column if not exists vehicle_seats smallint check (vehicle_seats between 1 and 8);
