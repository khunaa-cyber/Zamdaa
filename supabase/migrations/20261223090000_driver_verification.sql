-- Driver verification. Until now typing a car and a plate was enough to carry
-- passengers: nobody looked at a licence, and "verified" had no owner.
--
--  * Signing up as a driver takes three steps: who they are (face photo, family
--    and given name, birth date, gender), the car (make and model, colour, year,
--    seats, plate, a photo of it) and the papers (licence with its number,
--    vehicle certificate, insurance, with the expiry dates). The five photos go
--    to a private bucket.
--  * An admin (profiles.role = 'admin') approves or rejects. driver_kyc.review_status
--    is the only source of truth; profiles.is_verified and the old *_status
--    columns are derived from it by a trigger.
--  * Changing the name, car, plate or a document takes the approval away.
--  * Only an approved driver's routes are shown and can be booked. Drivers who
--    registered before this migration keep working until grace_until.
--
-- Photos are deleted 30 days after the decision (the face photo stays while the
-- driver is approved). Storage files can only be removed through the Storage
-- API, so the admin screen does it: see driver_files_to_delete().

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

alter table public.driver_kyc
  add column if not exists review_status text not null default 'incomplete'
    check (review_status in ('incomplete', 'submitted', 'approved', 'rejected', 'expired')),
  add column if not exists license_expires_at date,
  add column if not exists insurance_expires_at date,
  add column if not exists consent_at timestamptz,
  add column if not exists submitted_at timestamptz,
  add column if not exists reviewed_at timestamptz,
  add column if not exists reject_reason text,
  add column if not exists grace_until timestamptz,
  add column if not exists last_name text check (char_length(last_name) <= 40),
  add column if not exists first_name text check (char_length(first_name) <= 40),
  add column if not exists birth_date date,
  add column if not exists license_number text check (char_length(license_number) <= 20),
  add column if not exists vehicle_year smallint check (vehicle_year between 1980 and 2100);

-- The driver fills these in; the review columns above stay out of their reach.
-- The licence number arrives with the licence photo, through submit_driver_documents().
grant insert (last_name, first_name, birth_date, vehicle_year) on public.driver_kyc to authenticated;
grant update (last_name, first_name, birth_date, vehicle_year) on public.driver_kyc to authenticated;

create table public.driver_documents (
  user_id uuid not null references public.driver_kyc(user_id) on delete cascade,
  kind text not null check (kind in ('face', 'vehicle_photo', 'license', 'vehicle_certificate', 'insurance')),
  path text not null unique,
  created_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.driver_documents enable row level security;
revoke all on public.driver_documents from anon, authenticated;
grant select on public.driver_documents to authenticated;

-- ---------------------------------------------------------------------------
-- Who is who
-- ---------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

/** May this driver's routes be shown and booked right now? */
create or replace function public.driver_may_publish(p_driver_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.driver_kyc k
    where k.user_id = p_driver_id
      and btrim(coalesce(k.vehicle_plate, '')) <> '' and btrim(coalesce(k.vehicle_model, '')) <> ''
      and (
        (k.review_status = 'approved'
          and k.license_expires_at >= (now() at time zone 'Asia/Ulaanbaatar')::date
          and k.insurance_expires_at >= (now() at time zone 'Asia/Ulaanbaatar')::date)
        or k.grace_until > now()
      )
  );
$$;

/** A passenger keeps seeing the route they booked, whatever happens to the driver's approval. */
create or replace function public.has_booking_on_route(p_route_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bookings where route_id = p_route_id and passenger_id = auth.uid());
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
revoke execute on function public.driver_may_publish(uuid), public.has_booking_on_route(uuid) from public;
grant execute on function public.driver_may_publish(uuid), public.has_booking_on_route(uuid) to anon, authenticated;

create policy "documents owner or admin read" on public.driver_documents for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- driver_kyc: plate format, approval lost on change, derived columns
-- ---------------------------------------------------------------------------

create or replace function public.driver_kyc_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.vehicle_plate is not null then
    new.vehicle_plate := upper(regexp_replace(new.vehicle_plate, '[\s-]', '', 'g'));
    if new.vehicle_plate !~ '^[0-9]{4}[АБВГДЕЁЖЗИЙКЛМНОӨПРСТУҮФХЦЧШЩЪЫЬЭЮЯ]{2,3}$'
       and (tg_op = 'INSERT' or new.vehicle_plate is distinct from old.vehicle_plate) then
      raise exception 'Invalid plate' using errcode = 'P0001';
    end if;
  end if;

  if tg_op = 'UPDATE' and (new.vehicle_plate is distinct from old.vehicle_plate or new.vehicle_model is distinct from old.vehicle_model) then
    -- Another car: its photo, certificate and insurance have to be shown again.
    delete from public.driver_documents where user_id = new.user_id and kind in ('vehicle_photo', 'vehicle_certificate', 'insurance');
    new.review_status := 'incomplete';
    new.insurance_expires_at := null;
  elsif tg_op = 'UPDATE' and old.review_status in ('submitted', 'approved') and new.review_status = old.review_status and (
      new.last_name is distinct from old.last_name or new.first_name is distinct from old.first_name
      or new.birth_date is distinct from old.birth_date or new.license_number is distinct from old.license_number
      or new.vehicle_year is distinct from old.vehicle_year or new.vehicle_seats is distinct from old.vehicle_seats) then
    -- Details an admin compared with the photos: changed ones are checked again.
    new.review_status := 'incomplete';
  end if;

  new.id_status := case when new.review_status in ('approved', 'rejected') then new.review_status else 'pending' end;
  new.license_status := new.id_status;
  new.insurance_status := new.id_status;
  new.selfie_status := new.id_status;
  return new;
end;
$$;

create trigger driver_kyc_guard before insert or update on public.driver_kyc
  for each row execute procedure public.driver_kyc_guard();

create or replace function public.driver_kyc_sync_badge()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set is_verified = (new.review_status = 'approved')
  where id = new.user_id and is_verified is distinct from (new.review_status = 'approved');
  return null;
end;
$$;

create trigger driver_kyc_sync_badge after insert or update on public.driver_kyc
  for each row execute procedure public.driver_kyc_sync_badge();

-- Two approved drivers cannot share a plate. An unchecked claim on somebody
-- else's plate must not lock the real owner out, so only approvals count.
create unique index driver_kyc_approved_plate on public.driver_kyc (vehicle_plate) where review_status = 'approved';

-- ---------------------------------------------------------------------------
-- profiles: a new name needs a new check
-- ---------------------------------------------------------------------------

create or replace function public.profiles_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- The SQL Editor and the service role may correct mistakes.
  if auth.uid() is null then return new; end if;
  if new.full_name is distinct from old.full_name then
    update public.driver_kyc set review_status = 'incomplete'
    where user_id = new.id and review_status in ('submitted', 'approved');
  end if;
  return new;
end;
$$;

create trigger profiles_guard after update of full_name on public.profiles
  for each row execute procedure public.profiles_guard();

-- ---------------------------------------------------------------------------
-- Uploading and submitting
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('driver-documents', 'driver-documents', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

/** Files live under the driver's own folder. The cap stops one account from filling the bucket. */
create or replace function public.can_upload_driver_file(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select split_part(p_name, '/', 1) = auth.uid()::text
     and exists (select 1 from public.driver_kyc where user_id = auth.uid())
     and (select count(*) from storage.objects where bucket_id = 'driver-documents' and split_part(name, '/', 1) = auth.uid()::text) < 40;
$$;

/** The driver, an admin, and for the face photo the passenger of an accepted or started ride. */
create or replace function public.can_read_driver_file(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select split_part(p_name, '/', 1) = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1
        from public.driver_documents d
        join public.driver_kyc k on k.user_id = d.user_id and k.review_status = 'approved'
        join public.driver_routes r on r.driver_id = d.user_id
        join public.bookings b on b.route_id = r.id
        where d.path = p_name and d.kind = 'face' and b.passenger_id = auth.uid() and b.status in ('ACCEPTED', 'IN_PROGRESS')
      );
$$;

revoke execute on function public.can_upload_driver_file(text), public.can_read_driver_file(text) from public, anon;
grant execute on function public.can_upload_driver_file(text), public.can_read_driver_file(text) to authenticated;

-- No update policy: a file an admin has looked at can never be swapped in place.
create policy "driver files upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'driver-documents' and public.can_upload_driver_file(name));
create policy "driver files read" on storage.objects for select to authenticated
  using (bucket_id = 'driver-documents' and public.can_read_driver_file(name));
create policy "driver files admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'driver-documents' and (select public.is_admin()));

/** Records an uploaded photo as the driver's current document of that kind. */
create or replace function public.save_driver_document(p_kind text, p_path text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = 'P0001'; end if;
  perform 1 from public.driver_kyc where user_id = v_uid for update;
  if not found then raise exception 'Register a car first' using errcode = 'P0001'; end if;
  if split_part(p_path, '/', 1) <> v_uid::text
     or not exists (select 1 from storage.objects where bucket_id = 'driver-documents' and name = p_path) then
    raise exception 'File not found' using errcode = 'P0001';
  end if;
  insert into public.driver_documents(user_id, kind, path) values (v_uid, p_kind, p_path)
  on conflict (user_id, kind) do update set path = excluded.path, created_at = now();
  update public.driver_kyc set review_status = 'incomplete', updated_at = now()
  where user_id = v_uid and review_status in ('submitted', 'approved');
end;
$$;

/** Sends the documents to the admins. Calling it means the driver ticked the consent box. */
create or replace function public.submit_driver_documents(p_license_number text, p_license_expires_at date, p_insurance_expires_at date, p_consent boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_kyc public.driver_kyc;
  v_today date := (now() at time zone 'Asia/Ulaanbaatar')::date;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = 'P0001'; end if;
  select * into v_kyc from public.driver_kyc where user_id = v_uid for update;
  if not found or btrim(coalesce(v_kyc.vehicle_plate, '')) = '' then raise exception 'Register a car first' using errcode = 'P0001'; end if;
  if v_kyc.review_status in ('submitted', 'approved') then raise exception 'Already submitted' using errcode = 'P0001'; end if;
  if p_consent is not true then raise exception 'Consent required' using errcode = 'P0001'; end if;
  if p_license_expires_at is null or p_insurance_expires_at is null or p_license_expires_at < v_today or p_insurance_expires_at < v_today then
    raise exception 'Document expired' using errcode = 'P0001';
  end if;
  p_license_number := upper(regexp_replace(coalesce(p_license_number, ''), '\s', '', 'g'));
  if p_license_number !~ '^[0-9A-ZА-ЯӨҮЁ]{5,20}$' then raise exception 'Invalid licence number' using errcode = 'P0001'; end if;
  if btrim(coalesce(v_kyc.last_name, '')) = '' or btrim(coalesce(v_kyc.first_name, '')) = '' or v_kyc.birth_date is null then
    raise exception 'Details missing' using errcode = 'P0001';
  end if;
  if (select count(*) from public.driver_documents d
      join storage.objects o on o.bucket_id = 'driver-documents' and o.name = d.path
      where d.user_id = v_uid) < 5 then
    raise exception 'Documents missing' using errcode = 'P0001';
  end if;

  update public.driver_kyc
     set review_status = 'submitted', submitted_at = now(), consent_at = now(), reject_reason = null, reviewed_at = null,
         license_number = p_license_number, license_expires_at = p_license_expires_at, insurance_expires_at = p_insurance_expires_at,
         updated_at = now()
   where user_id = v_uid;

  insert into public.notifications(recipient_id, title, body, payload)
  select id, 'Жолоочийн баримт ирлээ', 'Шалгах шинэ жолооч байна.', jsonb_build_object('type', 'driver_submitted', 'driver_id', v_uid)
  from public.profiles where role = 'admin';
end;
$$;

-- ---------------------------------------------------------------------------
-- Reviewing
-- ---------------------------------------------------------------------------

create or replace function public.driver_review_queue()
returns table (
  user_id uuid, full_name text, phone text, last_name text, first_name text, birth_date date, gender text,
  license_number text, vehicle_model text, vehicle_year smallint, vehicle_plate text, vehicle_seats smallint,
  license_expires_at date, insurance_expires_at date, submitted_at timestamptz, same_plate_count integer
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
    select k.user_id, p.full_name, p.phone, k.last_name, k.first_name, k.birth_date, p.gender,
           k.license_number, k.vehicle_model, k.vehicle_year, k.vehicle_plate, k.vehicle_seats,
           k.license_expires_at, k.insurance_expires_at, k.submitted_at,
           (select count(*)::integer from public.driver_kyc o where o.vehicle_plate = k.vehicle_plate and o.user_id <> k.user_id)
    from public.driver_kyc k join public.profiles p on p.id = k.user_id
    where k.review_status = 'submitted'
    order by k.submitted_at;
end;
$$;

/**
 * p_submitted_at is the submission the admin was looking at: if the driver sent
 * something else meanwhile, the decision is refused.
 */
create or replace function public.review_driver(p_user_id uuid, p_submitted_at timestamptz, p_approve boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_kyc public.driver_kyc;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_approve is null then raise exception 'Decision required' using errcode = 'P0001'; end if;
  if not p_approve and v_reason is null then raise exception 'Reason required' using errcode = 'P0001'; end if;
  select * into v_kyc from public.driver_kyc where user_id = p_user_id for update;
  if not found or v_kyc.review_status <> 'submitted' or v_kyc.submitted_at is distinct from p_submitted_at then
    raise exception 'Submission changed' using errcode = 'P0001';
  end if;

  update public.driver_kyc
     set review_status = case when p_approve then 'approved' else 'rejected' end,
         reject_reason = case when p_approve then null else v_reason end,
         reviewed_at = now(), grace_until = null, updated_at = now()
   where user_id = p_user_id;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), case when p_approve then 'driver_approved' else 'driver_rejected' end, 'driver_kyc', p_user_id::text,
          jsonb_build_object('plate', v_kyc.vehicle_plate, 'reason', v_reason));

  insert into public.notifications(recipient_id, title, body, payload)
  values (p_user_id,
          case when p_approve then 'Та баталгаажлаа' else 'Баримт буцаагдлаа' end,
          case when p_approve then 'Одоо чиглэлээ нийтэлж, зорчигч авч болно.' else 'Шалтгаан: ' || v_reason end,
          jsonb_build_object('type', 'driver_reviewed', 'approved', p_approve));
exception
  when unique_violation then raise exception 'Plate already approved' using errcode = 'P0001';
end;
$$;

/** Files no longer needed: replaced ones, and documents 30 days after the decision. */
create or replace function public.driver_files_to_delete()
returns setof text language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
    select o.name::text
    from storage.objects o
    left join public.driver_documents d on d.path = o.name
    left join public.driver_kyc k on k.user_id = d.user_id
    where o.bucket_id = 'driver-documents'
      and ((d.path is null and o.created_at < now() - interval '1 day')
        or (k.review_status in ('approved', 'rejected', 'expired') and k.reviewed_at < now() - interval '30 days'
            and not (d.kind = 'face' and k.review_status = 'approved')))
    limit 500;
end;
$$;

/** Drops the records of documents whose file is gone. */
create or replace function public.forget_deleted_driver_files()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_count integer;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  delete from public.driver_documents d
  where not exists (select 1 from storage.objects o where o.bucket_id = 'driver-documents' and o.name = d.path);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

/** The face photo of the driver of my accepted or started ride; null when there is none. */
create or replace function public.my_ride_driver_photo(p_booking_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select d.path
  from public.bookings b
  join public.driver_routes r on r.id = b.route_id
  join public.driver_kyc k on k.user_id = r.driver_id and k.review_status = 'approved'
  join public.driver_documents d on d.user_id = r.driver_id and d.kind = 'face'
  where b.id = p_booking_id and b.passenger_id = auth.uid() and b.status in ('ACCEPTED', 'IN_PROGRESS');
$$;

revoke execute on function
  public.save_driver_document(text, text), public.submit_driver_documents(text, date, date, boolean), public.driver_review_queue(),
  public.review_driver(uuid, timestamptz, boolean, text), public.driver_files_to_delete(), public.forget_deleted_driver_files(),
  public.my_ride_driver_photo(uuid) from public, anon;
grant execute on function
  public.save_driver_document(text, text), public.submit_driver_documents(text, date, date, boolean), public.driver_review_queue(),
  public.review_driver(uuid, timestamptz, boolean, text), public.driver_files_to_delete(), public.forget_deleted_driver_files(),
  public.my_ride_driver_photo(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Routes and bookings of unapproved drivers
-- ---------------------------------------------------------------------------

drop policy if exists "routes public read published" on public.driver_routes;
create policy "routes public read published" on public.driver_routes for select using (
  driver_id = (select auth.uid())
  or (status = 'published' and public.driver_may_publish(driver_id))
  or public.has_booking_on_route(id)
);

drop policy if exists "routes driver insert" on public.driver_routes;
create policy "routes driver insert" on public.driver_routes for insert to authenticated with check (
  driver_id = (select auth.uid()) and public.driver_may_publish((select auth.uid()))
);

drop policy if exists "routes driver update" on public.driver_routes;
create policy "routes driver update" on public.driver_routes for update to authenticated
  using (driver_id = (select auth.uid()))
  with check (driver_id = (select auth.uid()) and (status <> 'published' or public.driver_may_publish((select auth.uid()))));

/** New requests and new accepts need an approved driver. Rides already accepted go on. */
create or replace function public.bookings_driver_approved()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' and not (new.status = 'ACCEPTED' and old.status is distinct from 'ACCEPTED') then return new; end if;
  if not public.driver_may_publish((select driver_id from public.driver_routes where id = new.route_id)) then
    raise exception 'Driver not approved' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger bookings_driver_approved before insert or update on public.bookings
  for each row execute procedure public.bookings_driver_approved();

-- ---------------------------------------------------------------------------
-- Expiry
-- ---------------------------------------------------------------------------

create or replace function public.expire_driver_approvals()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_count integer;
begin
  with expired as (
    update public.driver_kyc set review_status = 'expired', updated_at = now()
    where review_status = 'approved'
      and least(license_expires_at, insurance_expires_at) < (now() at time zone 'Asia/Ulaanbaatar')::date
    returning user_id
  )
  insert into public.notifications(recipient_id, title, body, payload)
  select user_id, 'Баримтын хугацаа дууслаа', 'Чиглэл нийтлэхийн тулд шинэ баримтаа оруулна уу.', jsonb_build_object('type', 'driver_expired')
  from expired;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function
  public.expire_driver_approvals(), public.bookings_driver_approved(), public.driver_kyc_guard(),
  public.driver_kyc_sync_badge(), public.profiles_guard() from public, anon, authenticated;

select cron.schedule('expire-driver-approvals', '10 * * * *', 'select public.expire_driver_approvals()');

-- ---------------------------------------------------------------------------
-- Drivers registered before this migration
-- ---------------------------------------------------------------------------

-- Nobody has been checked yet, so nobody starts as approved. Registered drivers
-- get 7 days to send their documents; the seeded test accounts, whose password
-- is in the repository, do not.
update public.driver_kyc k
   set grace_until = case when u.email like '%@test.local' then null else now() + interval '7 days' end
  from auth.users u
 where u.id = k.user_id;
update public.profiles set is_verified = false
 where is_verified and not exists (select 1 from public.driver_kyc k where k.user_id = profiles.id and k.review_status = 'approved');
