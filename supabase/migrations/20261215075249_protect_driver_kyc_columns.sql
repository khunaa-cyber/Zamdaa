-- RLS lets a user write their own driver_kyc row, which included the document
-- statuses: anyone could mark themselves as an approved driver. Column privileges
-- now leave only the car details to the user. Statuses and bank_account can be
-- changed only by the service role or in the SQL Editor.
--
-- user_id stays writable because the app's upsert sends it; the RLS policies
-- still require it to be the user's own id.

revoke all on public.driver_kyc from anon, authenticated;

grant select on public.driver_kyc to authenticated;
grant insert (user_id, vehicle_model, vehicle_plate, vehicle_seats, updated_at) on public.driver_kyc to authenticated;
grant update (user_id, vehicle_model, vehicle_plate, vehicle_seats, updated_at) on public.driver_kyc to authenticated;
