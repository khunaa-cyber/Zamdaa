create extension if not exists postgis;
create extension if not exists pgcrypto;

create type public.user_role as enum ('passenger', 'driver', 'admin');
create type public.route_status as enum ('draft', 'published', 'cancelled', 'completed');
create type public.booking_status as enum ('REQUESTED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
create type public.payment_status as enum ('PENDING', 'PAID', 'REFUNDED', 'FAILED');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text unique,
  full_name text,
  gender text,
  role public.user_role not null default 'passenger',
  rating_avg numeric(3,2) not null default 0,
  is_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.driver_kyc (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  id_status text not null default 'pending',
  license_status text not null default 'pending',
  vehicle_plate text,
  vehicle_model text,
  insurance_status text not null default 'pending',
  selfie_status text not null default 'pending',
  bank_account text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.driver_routes (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.profiles(id) on delete cascade,
  origin geography(point, 4326) not null,
  destination geography(point, 4326) not null,
  route_polyline geometry(linestring, 4326),
  departure_time timestamptz not null,
  is_recurring boolean not null default false,
  total_seats smallint not null check (total_seats between 1 and 8),
  available_seats smallint not null check (available_seats between 0 and total_seats),
  max_detour_km numeric(6,2) not null default 5,
  female_only boolean not null default false,
  status public.route_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index driver_routes_origin_gix on public.driver_routes using gist(origin);
create index driver_routes_destination_gix on public.driver_routes using gist(destination);
create index driver_routes_polyline_gix on public.driver_routes using gist(route_polyline);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.driver_routes(id) on delete restrict,
  passenger_id uuid not null references public.profiles(id) on delete cascade,
  pickup geography(point, 4326) not null,
  dropoff geography(point, 4326) not null,
  shared_km numeric(8,2),
  detour_km numeric(8,2),
  pin_code text,
  status public.booking_status not null default 'REQUESTED',
  wait_fee integer not null default 0,
  final_price integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete restrict,
  method text,
  amount_paid integer not null default 0,
  refund_amount integer not null default 0,
  platform_fee integer not null default 0,
  driver_payout integer not null default 0,
  status public.payment_status not null default 'PENDING',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.impact_logs (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  counterfactual_mode text,
  replaced_km numeric(8,2),
  detour_km numeric(8,2),
  net_co2_kg numeric(10,3),
  money_saved_mnt integer,
  created_at timestamptz not null default now()
);

create table public.safety_events (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings(id) on delete set null,
  triggered_by uuid not null references public.profiles(id) on delete cascade,
  event_type text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.gps_locations (
  id bigserial primary key,
  route_id uuid not null references public.driver_routes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  location geography(point, 4326) not null,
  recorded_at timestamptz not null default now()
);
create index gps_locations_route_time_idx on public.gps_locations(route_id, recorded_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigserial primary key,
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, phone, full_name)
  values (new.id, new.phone, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do update set phone = excluded.phone;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update of phone on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.reserve_seat(
  p_route_id uuid,
  p_pickup geography(point, 4326),
  p_dropoff geography(point, 4326)
)
returns public.bookings
language plpgsql security definer set search_path = public as $$
declare
  v_booking public.bookings;
  v_route public.driver_routes;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into v_route
  from public.driver_routes
  where id = p_route_id
  for update;

  if not found then raise exception 'Route not found'; end if;
  if v_route.status <> 'published' then raise exception 'Route is not published'; end if;
  if v_route.available_seats < 1 then raise exception 'No available seats'; end if;

  insert into public.bookings(route_id, passenger_id, pickup, dropoff)
  values (p_route_id, auth.uid(), p_pickup, p_dropoff)
  returning * into v_booking;

  update public.driver_routes
  set available_seats = available_seats - 1, updated_at = now()
  where id = p_route_id;

  return v_booking;
end;
$$;

create or replace function public.cleanup_expired_gps()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_deleted integer;
begin
  delete from public.gps_locations where recorded_at < now() - interval '30 days';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

alter table public.profiles enable row level security;
alter table public.driver_kyc enable row level security;
alter table public.driver_routes enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
alter table public.impact_logs enable row level security;
alter table public.safety_events enable row level security;
alter table public.gps_locations enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

create policy "profiles read public" on public.profiles for select using (true);
create policy "profiles owner update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "kyc owner read" on public.driver_kyc for select using (user_id = auth.uid());
create policy "kyc owner insert" on public.driver_kyc for insert with check (user_id = auth.uid());
create policy "kyc owner update" on public.driver_kyc for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "routes public read published" on public.driver_routes for select using (status = 'published' or driver_id = auth.uid());
create policy "routes driver insert" on public.driver_routes for insert with check (driver_id = auth.uid());
create policy "routes driver update" on public.driver_routes for update using (driver_id = auth.uid()) with check (driver_id = auth.uid());
create policy "routes driver delete" on public.driver_routes for delete using (driver_id = auth.uid());

create policy "bookings participants read" on public.bookings for select using (
  passenger_id = auth.uid() or exists (
    select 1 from public.driver_routes r where r.id = route_id and r.driver_id = auth.uid()
  )
);
create policy "bookings passenger insert" on public.bookings for insert with check (passenger_id = auth.uid());
create policy "bookings participant update" on public.bookings for update using (
  passenger_id = auth.uid() or exists (
    select 1 from public.driver_routes r where r.id = route_id and r.driver_id = auth.uid()
  )
);

create policy "payments participant read" on public.payments for select using (exists (
  select 1 from public.bookings b join public.driver_routes r on r.id = b.route_id
  where b.id = booking_id and (b.passenger_id = auth.uid() or r.driver_id = auth.uid())
));

create policy "impact participant read" on public.impact_logs for select using (exists (
  select 1 from public.bookings b join public.driver_routes r on r.id = b.route_id
  where b.id = booking_id and (b.passenger_id = auth.uid() or r.driver_id = auth.uid())
));
create policy "impact participant insert" on public.impact_logs for insert with check (exists (
  select 1 from public.bookings b join public.driver_routes r on r.id = b.route_id
  where b.id = booking_id and (b.passenger_id = auth.uid() or r.driver_id = auth.uid())
));

create policy "safety owner read" on public.safety_events for select using (triggered_by = auth.uid());
create policy "safety owner insert" on public.safety_events for insert with check (triggered_by = auth.uid());

create policy "gps route participant read" on public.gps_locations for select using (exists (
  select 1 from public.bookings b join public.driver_routes r on r.id = b.route_id
  where r.id = route_id and (b.passenger_id = auth.uid() or r.driver_id = auth.uid())
));
create policy "gps route owner insert" on public.gps_locations for insert with check (
  user_id = auth.uid() and exists (select 1 from public.driver_routes r where r.id = route_id and r.driver_id = auth.uid())
);

create policy "notifications owner" on public.notifications for all
  using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

revoke all on public.payments from anon, authenticated;
revoke all on public.audit_logs from anon, authenticated;
grant select on public.profiles, public.driver_routes to anon, authenticated;
grant all on public.profiles, public.driver_kyc, public.bookings, public.impact_logs, public.safety_events, public.gps_locations, public.notifications to authenticated;
grant all on public.driver_routes to authenticated;
grant execute on function public.reserve_seat(uuid, geography(point, 4326), geography(point, 4326)) to authenticated;
