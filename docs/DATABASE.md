# Database Connection — Supabase

The app includes a Supabase JavaScript client in `src/features/database/supabase.ts`. Configure `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Only `EXPO_PUBLIC_*` variables are used by the Expo bundle.

The schema lives in `supabase/migrations/`, applied in this order:

| Migration | What it does |
| --- | --- |
| `202612020001_initial_zamdaa_schema.sql` | Profiles, KYC, routes, bookings, payments, impact, safety, GPS, notifications and audit tables; PostGIS, row-level security, spatial indexes, and `cleanup_expired_gps` for 30-day retention |
| `20261215065039_booking_request_statuses.sql` | Adds the booking statuses `REJECTED` and `EXPIRED` |
| `20261215065650_ride_request_flow.sql` | Adds `request_ride`, booking transition checks, automatic seat counts, request expiry, notification rows and Realtime for `bookings`; removes `reserve_seat` |
| `20261215070539_protect_profile_columns.sql` | Limits which `profiles` columns each role may read or change; adds `my_profile()` |
| `20261215072020_release_abandoned_bookings.sql` | `expire_stale_requests()` also cancels abandoned rides |
| `20261215074554_driver_vehicle_seats.sql` | Adds `driver_kyc.vehicle_seats` (1–8) |
| `20261215075249_protect_driver_kyc_columns.sql` | Lets users change only the car details on their own `driver_kyc` row |
| `20261216022216_enforce_driver_rules.sql` | Requires a registered car to publish a route; hides the boarding code and checks it in `start_ride`; blocks API calls to internal functions; limits who reads GPS points |
| `20261216022219_schedule_stale_requests.sql` | Runs `expire_stale_requests()` every minute with pg_cron |
| `20261216023200_ride_vehicle_and_cancel_reason.sql` | `my_ride_vehicle` shows the passenger the car; `bookings.cancel_reason`; notifies the passenger when the driver cancels |
| `20261216024149_settle_completed_fares.sql` | Sets `bookings.final_price` when the driver drops a passenger off (same rule as `calculatePassengerFare`); trip history, driver earnings and the payment screen read it |
| `20261216024152_ride_along_driver_route.sql` | Driver-first rides: `request_ride` accepts pickup/drop-off points only on the route's `route_polyline` (within 120 m, in driving order); detour 0, shared km measured along the path |
| `20261216040000_roll_recurring_routes.sql` | Moves each published recurring route to its next Monday–Friday run 30 min after it leaves (pg_cron, every 10 min) |
| `20261222080000_abandon_by_booked_run.sql` | `bookings.run_departure` keeps the departure of the run a booking was made for; an unfinished ride is closed 12 h after that run, so rolling a recurring route forward no longer keeps it open |
| `20261222090000_planned_detour_routes.sql` | Routes may detour: `request_ride` lets the car fetch a passenger more than 120 m from `route_polyline` when the driver allows it (out-and-back × 1.3 as `detour_km`, all detours within `max_detour_km`, checked again on accept); `driver_routes.planned_polyline` holds the driver's planned path, hidden from the API and cleared on a new run |
| `20261222100000_flat_per_km_fare.sql` | `passenger_fare` becomes 800₮ × km ridden for every passenger (no rounding to 100₮, detour not charged, no cost cap); `final_price` is still set at drop-off |
| `20261223090000_driver_verification.sql` | Three-step driver sign-up (person, car, papers) and admin approval before drivers can publish or accept rides; see [Driver documents](#driver-documents) |

## Deploy the migrations

> **Not yet on the live project (as of 2026-12-22):** `20261222080000_abandon_by_booked_run.sql`, `20261222090000_planned_detour_routes.sql`, `20261222100000_flat_per_km_fare.sql` and `20261223090000_driver_verification.sql` have not been applied to `avdtgluxwequlynpclna`. Until they are, rides left open on recurring routes keep their seat, door pickups are refused with "Not on route", the driver app skips saving `planned_polyline`, and the server still settles fares with the old cost-sharing rule. Apply them in this order. Whether `20261216040000_roll_recurring_routes.sql` was applied has not been confirmed.

Apply the migrations through the Supabase CLI, which skips those already applied:

```bash
npx supabase login
npx supabase link --project-ref avdtgluxwequlynpclna
npx supabase db push --remote --dry-run   # lists what would be applied
npx supabase db push --remote
```

Supabase CLI 3 pushes to the local Docker stack unless `--remote` is given.

Use the publishable/anon key only in the app. Never place a Supabase database password, service-role key, or personal access token in source code or `EXPO_PUBLIC_*` variables.

`public.cleanup_expired_gps()` is not scheduled yet. Before the app starts recording GPS points, schedule it daily with pg_cron. Only the service role and the SQL Editor may call it.

## Mobile data flow

`src/features/database/driver-route-repository.ts` reads published routes directly from Supabase using the publishable key and the database RLS policies, including each route's road path (`route_polyline`, which PostgREST returns as GeoJSON). The passenger app matches the trip against those paths on the phone (see [How a passenger is matched to a route](#how-a-passenger-is-matched-to-a-route)); the server checks the chosen points again in `request_ride`.

The app does not write payments or final fares; those remain demo-only until server endpoints enforce the production rules. Booking changes go to the database, which checks them (see [Ride request flow](#ride-request-flow)). If Supabase is not configured, the route list uses the existing demo fixture as an Expo Go-compatible fallback.

The current public route query intentionally selects only the driver's display name, rating, and verification flag. Phone numbers, bank accounts, KYC documents, payments, and audit logs are not selected by the app.

## Route access

Anyone may read published routes of drivers who may publish (RLS); a driver also reads their own routes, and a passenger the routes they booked. Every `driver_routes` column is readable except `planned_polyline`: the planned path passes riders' own addresses, so nobody reads it through the API. Only the route's driver may write a route, including its planned path. A plan belongs to one run: it is cleared whenever `departure_time` changes. New `driver_routes` columns are private until a migration grants access to them.

## Profile access

| Who | May read | May change |
| --- | --- | --- |
| Not signed in | `id`, `full_name`, `rating_avg`, `is_verified` | Nothing |
| Signed in | The same plus `gender` | Own `full_name`, `phone`, `gender` |

The phone number is readable only by its owner, through `my_profile()`. `role`, `is_verified` and `rating_avg` can be changed only by the service role or in the SQL Editor. New `profiles` columns are private until a migration grants access to them, and `select *` on the table is refused.

## Ride request flow

1. The passenger calls `request_ride(p_route_id, p_pickup, p_dropoff, p_shared_km)`. Direct inserts into `bookings` are refused. The function rejects the request when:
   - the route is not published, is full, belongs to the passenger, or departed more than 5 minutes ago;
   - the route is women-only and the passenger's profile gender is not female;
   - the drop-off does not come after the pickup along the route's path ("Wrong direction");
   - a point is more than 120 m from the path and the route allows no detour ("Not on route");
   - fetching the passenger would push the route's detours (accepted and started rides plus this one) over `max_detour_km` ("Route too far"); routes saved without a path use the older straight-line detour check;
   - the passenger already has an unfinished booking.
2. The new booking is `REQUESTED` with a boarding code (`pin_code`) and an `expires_at`: 3 minutes, or less when the route leaves sooner (at least 1 minute). It does not take a seat yet.
3. The driver accepts or declines. Accepting re-checks the seats and the detour budget, since other requests may have been accepted meanwhile. `available_seats` is recomputed from the bookings that hold a seat, so any value the app sends is overwritten.
4. The `bookings_guard` trigger allows only these changes:

| From | Passenger may set | Driver may set |
| --- | --- | --- |
| `REQUESTED` | `CANCELLED`; `EXPIRED` after the deadline | `ACCEPTED`, `REJECTED`, `CANCELLED`, `EXPIRED` |
| `ACCEPTED` | `CANCELLED` | `CANCELLED`; `IN_PROGRESS` only through `start_ride` |
| `IN_PROGRESS` | — | `COMPLETED`, `CANCELLED` |

After the deadline a request can only become `EXPIRED` or `CANCELLED`.

An `ACCEPTED` or `IN_PROGRESS` ride left untouched is abandoned 12 hours after its last change or the departure of the run it was booked for (`bookings.run_departure`, set once when the booking is made), whichever is later. A recurring route's `departure_time` moves on every day, so the booking keeps its own run's time. The ride becomes `CANCELLED`, which frees the seat and lets the passenger book again. Nobody is charged or paid for it.

pg_cron calls `expire_stale_requests()` every minute and `roll_recurring_routes()` every 10 minutes (moves a published recurring route to its next Monday–Friday run 30 minutes after it leaves). `expire_stale_requests()` also runs on every new request and when a passenger's app sees a stale booking.

### Boarding code

Neither side can select `bookings.pin_code`. The passenger reads their own code through `my_boarding_code(p_booking_id)` while the booking is unfinished. The driver types it in and the app calls `start_ride(p_booking_id, p_pin)`, which returns `{ ok, attempts_left }`. After 5 wrong codes the booking can no longer start; the driver can only cancel it as a no-show.

New `bookings` columns are private until a migration grants access to them, `select *` on the table is refused, and users may update only `status`, `updated_at` and `cancel_reason`. `detour_km`, `shared_km`, `run_departure` and `final_price` are set by the database alone.

### Car details

`driver_kyc` stays readable only by its owner. While a ride is `ACCEPTED` or `IN_PROGRESS`, its passenger gets the car model and plate from `my_ride_vehicle(p_booking_id)`. The car's colour is not recorded.

### Cancellation reason

`bookings_guard` sets `cancel_reason` itself: `passenger`, `driver`, or `no_show` when the driver's app asks for it on an `ACCEPTED` booking. `expire_stale_requests()` writes `abandoned`. Older cancelled bookings have no reason.

Both apps listen to `bookings` through Realtime, limited by RLS. Polling is the fallback: every 10 seconds for passengers and 15 seconds for drivers. Status changes also add rows to `notifications`, which the app lists behind the bell on the home screen. A passenger is told when the driver accepts, declines, cancels or marks a no-show, and when nobody answers; a driver is told about new requests and passenger cancellations. An abandoned ride notifies nobody. There are no push notifications yet, so nothing arrives while the app is closed.

The SQL Editor and the service role bypass the transition checks.

## Driver data flow

Drivers use the app-wide Supabase sign-in (`/auth/sign-in`, `features/auth`). After sign-in the driver screens switch from demo fixtures to `src/features/database/driver-repository.ts`, and every call runs under RLS as that driver:

| Driver action | Database write |
| --- | --- |
| Quick offer (Хурдан санал) | `insert driver_routes` (`is_recurring = false`, `status = published`); the previous offer becomes `cancelled` |
| Recurring route add / edit / pause | `insert` / `update driver_routes` (`is_recurring = true`, `published` ↔ `draft`) |
| Accept passengers | `bookings.status = ACCEPTED` |
| Decline a request | `bookings.status = REJECTED` |
| No-show | `bookings.status = CANCELLED`, `cancel_reason = no_show`; the database returns the seat |
| Start the trip | orders the stops on the phone, then `update driver_routes.planned_polyline` with the road path through them (skipped quietly if it fails) |
| PIN verified at pickup | `start_ride(booking, code)` sets `bookings.status = IN_PROGRESS` |
| Drop-off | `bookings.status = COMPLETED` |
| Finish a quick offer | route `completed`, waiting requests `CANCELLED` (a recurring route stays `published`) |
| Cancel offer | route `cancelled`, its waiting and accepted bookings `CANCELLED` |

Reads (`driver_routes` of the driver plus `bookings` on them with the passenger's name, gender and rating) refresh on Realtime events and every 15 seconds. Trip history and earnings come from the passengers dropped off in the last 30 days: the fare the database settled (`final_price`) when there is one, otherwise 800₮ × km. `final_price`, `wait_fee` and `payments` are not written by the app.

A signed-in user registers before the driver section opens: name and phone go to `profiles`, car model, plate and seats to their own `driver_kyc` row. They then send their documents (see [Driver documents](#driver-documents)). Guest demo mode uses a 5-step demo checklist instead, stored only on the device. The database refuses a published route from a user without a car model and plate, and from a driver whose documents are not approved.

Limitations to close before production (D07): recurring weekdays are not stored (the schema only has `is_recurring`, so recurring routes are treated as Monday–Friday); passenger ratings and insurance expiry have no table yet.

## Имэйлээр бүртгүүлэх ба баталгаажуулах

Апп одоогийн Supabase бүртгэлийг ашиглана. Имэйл баталгаажуулах шаардлагыг алгасахгүй. Бүртгэл үүсгэх болон захидал дахин хүсэхэд `emailRedirectTo`-г тухайн вэбийн `/auth/callback` хуудас руу заана. Expo Go болон утасны хувилбарт `expo-linking`-ийн үүсгэсэн аппын холбоосыг ашиглана.

Supabase-ийн **Authentication → URL Configuration** хэсэгт:

- **Site URL**-д аппын ашиглах үндсэн HTTPS хаягийг тохируулна.
- **Redirect URLs**-д урьдчилан харах болон нийтэд гаргасан хувилбар бүрийн `/auth/callback` хаягийг тус тус нэмнэ. Жишээ нь `https://zamdaa.dev.sea.maestroliving.app/auth/callback`.
- Өөрийн утасны build-д `zamdaa://auth/callback`, Expo Go-д тухайн хөгжүүлэлтийн сессийн холбоосыг зөвшөөрнө. Хөгжүүлэлтийн өргөн зөвшөөрлийг бодит орчинд ашиглахгүй.

Баталгаажуулах имэйл ирэхгүй байвал **Authentication → Email / SMTP Settings** болон Auth логийг шалгана. Анхдагч илгээгчийн хүлээн авагч, давтамжийн хязгаар захидал хүрэхэд нөлөөлж болно; бодит хэрэглэгчдэд илгээхэд Supabase дээр баталгаажсан өөрийн SMTP илгээгчийг тохируулна. Аппын нийтэд ил байдаг түлхүүр эдгээр удирдлагын тохиргоог өөрчилж чадахгүй. Илгээх хүсэлт амжилттай болсон нь хүлээн авагчийн шуудангийн хайрцагт хүрснийг батлахгүй.

Бүртгүүлсний дараах дэлгэц болон баталгаажаагүй бүртгэлээр нэвтрэх үед **Баталгаажуулах имэйл дахин авах** товч гарна. Дахин хүсэлт бүрийн дараа 60 секунд хүлээнэ. `/auth/callback` нь хуучин implicit холбоос, PKCE код болон `token_hash` холбоосыг шалгаж, Supabase-аас зөв сесс авсан үед нэвтрүүлнэ. Холбоосын нууц параметрийг браузерын хаягаас арилгана. Хүчингүй холбоосоор нэвтрүүлэхгүй; шинэ холбоос авах заавар харуулна.

### Нууц үг сэргээх

Нэвтрэх дэлгэцийн **Нууц үгээ мартсан уу?** холбоос `/auth/forgot-password` хуудсыг нээнэ. И-мэйл оруулахад `resetPasswordForEmail` сэргээх захидал илгээнэ. Бүртгэлгүй хаяг ч яг ижил хариу авна, тиймээс хэн бүртгэлтэйг тандах боломжгүй. Дахин хүсэх бүрийн дараа 60 секунд хүлээнэ. Захидлын холбоос `/auth/reset` хуудсыг нээж, Supabase-ийн сэргээх баталгааг (`type=recovery`) шалгаад шинэ нууц үг асууна. Нууц үг бүртгүүлэхийн адил дүрэмтэй: 8+ тэмдэгт, үсэг ба тоо. Хадгалсны дараа нүүр хуудас руу орно. Хүчингүй, хуучирсан холбоосонд шинэ холбоос авах заавар гарна.

Supabase дээр тохируулах:

- **Authentication → URL Configuration → Redirect URLs**-д вэб хувилбар бүрийн `/auth/reset` хаяг, `zamdaa://auth/reset` болон Expo Go-гийн хөгжүүлэлтийн холбоосыг нэмнэ. Эс бөгөөс Supabase холбоосыг Site URL руу илгээнэ.
- **Authentication → Email Templates → Reset Password** захидлыг монголоор бичиж болно. `{{ .ConfirmationURL }}` холбоосыг хэвээр үлдээнэ.
- Анхдагч илгээгч зөвхөн төслийн гишүүдийн хаяг руу, цөөн тоогоор илгээдэг. Бодит хэрэглэгчдэд (Gmail г.м.) хүргэхийн тулд **Email / SMTP Settings**-д өөрийн SMTP илгээгчийг тохируулна.

## How a passenger is matched to a route

Routes are driver-first: the car follows `driver_routes.route_polyline` unchanged.

1. **Saving the path.** Google Routes offers up to three ways and the driver picks one. The app simplifies it with Ramer–Douglas–Peucker (3 m tolerance, at most 400 points), so bends are kept. Without Google a straight line between the ends is saved, and the server then accepts points along that line even where no road runs.
2. **Finding where to board and get off.** For each published route the passenger app builds a graph and runs Dijkstra (`src/features/passenger/ride-along.ts`, `src/features/maps/graph.ts`):
   - nodes: the passenger's start, a point every ≤ 40 m along the path (plus the exact nearest points to the start and destination), the destination;
   - edges: walk start → route point (within 1.5 km, and only where the passenger arrives before the car), ride route point → next point (forward only), walk route point → destination;
   - cost: walking minutes × 2, riding minutes × 1, plus 2 minutes for boarding.
   The cheapest path gives the boarding and alighting points. Routes are then ranked by walking plus arrival time.
3. **The server checks it.** `request_ride` accepts the two points in driving order. Within 120 m of the path the passenger walks (detour 0). Further away the car fetches them only if the driver allows a detour: the out-and-back distance × 1.3 becomes `detour_km`, and all accepted detours on the route stay within `max_detour_km` (checked again when the driver accepts). The passenger app offers such a door pickup only when walking to the path does not work.
4. **The driver's stop order and planned path.** When the driver starts a trip with up to three riders, the app orders the six pickups and drop-offs with `bestSequence` (`packages/domain/src/engines/stop-sequencer.ts`): a Dijkstra search over the trip's states (where the car is, who was picked up, who was dropped off; each pickup before its drop-off, never more riders than seats) on road times from Google's route matrix (straight line × 1.3 without a key), finds the fastest order as long as nobody rides longer than 1.5 × their direct drive + 5 minutes. The road path through the stops (Google Routes with waypoints) is saved as `planned_polyline`; `route_polyline` stays the published path. The app plans again when a booking is accepted, cancelled or marked no-show, from the car's position once the trip is under way, and clears `planned_polyline` when no rider is left on the route.

## Driver documents

Driver sign-up in the app (`/driver/onboarding`, then `/driver/documents`) has three steps:

1. **Person:** face photo (front camera only), family name, given name, birth date (18 or older), gender, phone. Passengers see the face and «М.Хунцэнгэл» (initial of the family name + given name), which is saved to `profiles.full_name`; birth date and gender stay private.
2. **Car:** make and model from a list (the model caps the seat count), colour, year, seats, plate (4 digits + 3 Cyrillic letters; Latin letters are converted while typing), car photo. Saved as `driver_kyc.vehicle_model` = "Hyundai Accent · Цагаан", plus `vehicle_year`, `vehicle_seats`, `vehicle_plate`.
3. **Papers:** licence, vehicle certificate, insurance, the licence number, both expiry dates, consent.

That makes five photos (`driver_documents.kind`: `face`, `vehicle_photo`, `license`, `vehicle_certificate`, `insurance`). A person compares them; there is no automatic face or document recognition. Do not collect photos of national ID cards.

| Step | Function | Result in `driver_kyc.review_status` |
| --- | --- | --- |
| Upload to the private `driver-documents` bucket, then register it | `save_driver_document` | `incomplete` |
| Send for review | `submit_driver_documents` | `submitted` |
| Admin decides on the dashboard `/admin/drivers` (Профайл → Админ дашбоард; two columns on wide screens) | `review_driver` | `approved` or `rejected` with a reason |
| A document passes its expiry date (checked hourly) | `expire_driver_approvals` | `expired` |

- Only an approved, unexpired driver may publish, be requested or accept (`driver_may_publish`). `profiles.is_verified` follows the approval, so nobody sets it by hand.
- Changing the name, birth date, year, seats, the car or a photo cancels the approval. A new car or plate also needs a new car photo, vehicle certificate and insurance.
- Drivers registered before the migration keep publishing for 7 days (`grace_until`), shown to passengers as "Шалгагдаагүй".
- One approved driver per plate. Unchecked claims to the same plate are allowed and flagged to the admin, so a false claim cannot lock out the owner.
- A passenger sees the driver's face photo only while their ride is `ACCEPTED` or `IN_PROGRESS`.
- Document photos are deleted 30 days after the decision, and replaced photos as well. This runs when an admin opens `/admin/drivers`, because only the Storage API deletes files.

Appoint an admin in the SQL Editor. Nobody can do it from the app:

```sql
update public.profiles set role = 'admin' where id = '<user id>';
```

Never run `scripts/seed-supabase-demo.sql` on the live project: it creates an approved driver with a password that is in the repository.
