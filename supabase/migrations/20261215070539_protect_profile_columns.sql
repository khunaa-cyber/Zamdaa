-- RLS on profiles works per row, so it could not hide the phone number or protect
-- is_verified, role and rating_avg. Column privileges do:
--
--  * Everyone may read the public card of a driver: name, rating, verified badge.
--  * Signed-in users also see gender (drivers see it on ride requests).
--  * The phone number is readable only by its owner, through my_profile().
--  * Users may change only their own name, phone and gender.

revoke all on public.profiles from anon, authenticated;

grant select (id, full_name, rating_avg, is_verified) on public.profiles to anon;
grant select (id, full_name, gender, rating_avg, is_verified) on public.profiles to authenticated;
grant update (full_name, phone, gender, updated_at) on public.profiles to authenticated;

create or replace function public.my_profile()
returns setof public.profiles
language sql stable security definer set search_path = public as $$
  select * from public.profiles where id = auth.uid();
$$;

revoke execute on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;
