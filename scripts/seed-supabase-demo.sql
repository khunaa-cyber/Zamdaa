-- Repeatable demo fixture for Supabase production testing.
-- Test password for all accounts: Zamdaa2026!

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  is_super_admin, created_at, updated_at, is_sso_user, is_anonymous
) values
  (null, '10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'zamdaa.driver1@test.local', crypt('Zamdaa2026!', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb,
   '{"full_name":"Бат Жолооч"}'::jsonb, false, now(), now(), false, false),
  (null, '10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'zamdaa.passenger1@test.local', crypt('Zamdaa2026!', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb,
   '{"full_name":"Сараа Зорчигч"}'::jsonb, false, now(), now(), false, false)
on conflict (id) do update set
  encrypted_password = excluded.encrypted_password,
  email_confirmed_at = excluded.email_confirmed_at,
  updated_at = now();

insert into auth.identities (
  provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at, id
) values
  ('zamdaa.driver1@test.local', '10000000-0000-4000-8000-000000000001',
   '{"sub":"10000000-0000-4000-8000-000000000001","email":"zamdaa.driver1@test.local","email_verified":true}'::jsonb,
   'email', now(), now(), now(), '20000000-0000-4000-8000-000000000001'),
  ('zamdaa.passenger1@test.local', '10000000-0000-4000-8000-000000000002',
   '{"sub":"10000000-0000-4000-8000-000000000002","email":"zamdaa.passenger1@test.local","email_verified":true}'::jsonb,
   'email', now(), now(), now(), '20000000-0000-4000-8000-000000000002')
 on conflict (provider_id, provider) do update set
  identity_data = excluded.identity_data,
  last_sign_in_at = excluded.last_sign_in_at,
  updated_at = excluded.updated_at;

update public.profiles set
  phone = case id
    when '10000000-0000-4000-8000-000000000001' then '99110001'
    when '10000000-0000-4000-8000-000000000002' then '99110002'
  end,
  full_name = case id
    when '10000000-0000-4000-8000-000000000001' then 'Бат Жолооч'
    when '10000000-0000-4000-8000-000000000002' then 'Сараа Зорчигч'
  end,
  role = case id
    when '10000000-0000-4000-8000-000000000001' then 'driver'::public.user_role
    else 'passenger'::public.user_role
  end,
  rating_avg = case id
    when '10000000-0000-4000-8000-000000000001' then 4.85
    else 4.70
  end,
  is_verified = true,
  updated_at = now()
where id in (
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002'
);

-- An approved driver whose password is in this file: never run this on the live project.
insert into public.driver_kyc (user_id, vehicle_plate, vehicle_model, review_status, license_expires_at, insurance_expires_at, bank_account)
values (
  '10000000-0000-4000-8000-000000000001',
  '0001УХА', 'Toyota Prius', 'approved', current_date + 365, current_date + 365, 'TEST-BANK-ACCOUNT'
)
 on conflict (user_id) do update set
  review_status = excluded.review_status,
  license_expires_at = excluded.license_expires_at,
  insurance_expires_at = excluded.insurance_expires_at,
  vehicle_plate = excluded.vehicle_plate,
  vehicle_model = excluded.vehicle_model,
  bank_account = excluded.bank_account,
  updated_at = now();

insert into public.driver_routes (
  id, driver_id, origin, destination, route_polyline, departure_time,
  is_recurring, total_seats, available_seats, max_detour_km, female_only, status
) values (
  '30000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  st_setsrid(st_makepoint(106.9077, 47.9185), 4326)::geography,
  st_setsrid(st_makepoint(106.9350, 47.9148), 4326)::geography,
  st_setsrid(st_makeline(array[
    st_makepoint(106.9077, 47.9185),
    st_makepoint(106.9210, 47.9165),
    st_makepoint(106.9350, 47.9148)
  ]), 4326),
  now() + interval '2 hours', false, 4, 3, 5.0, false, 'published'
)
 on conflict (id) do update set
  origin = excluded.origin,
  destination = excluded.destination,
  route_polyline = excluded.route_polyline,
  departure_time = excluded.departure_time,
  available_seats = excluded.available_seats,
  status = excluded.status,
  updated_at = now();

insert into public.bookings (
  id, route_id, passenger_id, pickup, dropoff, shared_km, detour_km,
  pin_code, status, wait_fee, final_price
) values (
  '40000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  st_setsrid(st_makepoint(106.9120, 47.9180), 4326)::geography,
  st_setsrid(st_makepoint(106.9300, 47.9150), 4326)::geography,
  2.30, 0.40, '1234', 'ACCEPTED', 0, 6500
)
 on conflict (id) do update set
  status = excluded.status,
  final_price = excluded.final_price,
  updated_at = now();

insert into public.payments (
  id, booking_id, method, amount_paid, refund_amount, platform_fee, driver_payout, status
) values (
  '50000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  'qpay', 6500, 0, 650, 5850, 'PENDING'
)
 on conflict (booking_id) do update set
  amount_paid = excluded.amount_paid,
  platform_fee = excluded.platform_fee,
  driver_payout = excluded.driver_payout,
  status = excluded.status,
  updated_at = now();

insert into public.impact_logs (
  booking_id, counterfactual_mode, replaced_km, detour_km, net_co2_kg, money_saved_mnt
) values (
  '40000000-0000-4000-8000-000000000001',
  'taxi', 2.30, 0.40, 0.310, 3500
);

insert into public.notifications (
  recipient_id, title, body, payload
) values (
  '10000000-0000-4000-8000-000000000002',
  'Захиалга хүлээн зөвшөөрөгдлөө',
  'Жолооч таны хамтын аялалд хариу өглөө.',
  '{"booking_id":"40000000-0000-4000-8000-000000000001"}'::jsonb
);
