# Database Connection — Supabase

The app includes a Supabase JavaScript client in `src/features/database/supabase.ts`. Configure `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Only `EXPO_PUBLIC_*` variables are used by the Expo bundle.

The initial migration is at `supabase/migrations/202612020001_initial_zamdaa_schema.sql`. It creates the profiles, KYC, routes, bookings, payments, impact, safety, GPS, notifications, and audit tables. It enables PostGIS and row-level security, adds spatial indexes, creates the atomic `reserve_seat` function, and creates `cleanup_expired_gps` for 30-day retention.

## Deploy the migration

The migration must be applied in the Supabase SQL Editor or through the Supabase CLI:

```bash
npx supabase login
npx supabase link --project-ref avdtgluxwequlynpclna
npx supabase db push
```

Use the publishable/anon key only in the app. Never place a Supabase database password, service-role key, or personal access token in source code or `EXPO_PUBLIC_*` variables.

A scheduled job should call `public.cleanup_expired_gps()` at least once daily. If pg_cron is unavailable, run the function from an authenticated scheduled worker with the service role.

## Mobile data flow

`src/features/database/driver-route-repository.ts` reads published routes directly from Supabase using the publishable key and the database RLS policies. The passenger matches screen displays this live route data. PostGIS EWKB points are decoded locally to calculate the route's straight-line distance without calling Google APIs.

The mobile app does not write payments, final fares, or booking transitions directly. Those operations remain demo-only until authenticated server endpoints enforce the authoritative production rules. If Supabase is not configured, the route list uses the existing demo fixture as an Expo Go-compatible fallback.

The current public route query intentionally selects only the driver's display name, rating, and verification flag. Phone numbers, bank accounts, KYC documents, payments, and audit logs are not selected by the app.

## Driver data flow

Drivers use the app-wide Supabase sign-in (`/auth/sign-in`, `features/auth`). After sign-in the driver screens switch from demo fixtures to `src/features/database/driver-repository.ts`, and every call runs under RLS as that driver:

| Driver action | Database write |
| --- | --- |
| Quick offer (Хурдан санал) | `insert driver_routes` (`is_recurring = false`, `status = published`); the previous offer becomes `cancelled` |
| Recurring route add / edit / pause | `insert` / `update driver_routes` (`is_recurring = true`, `published` ↔ `draft`) |
| Accept passengers | `bookings.status = ACCEPTED` |
| Decline / no-show | `bookings.status = CANCELLED`, seat returned to `driver_routes.available_seats` |
| PIN verified at pickup | `bookings.status = IN_PROGRESS` (checked against `bookings.pin_code`) |
| Drop-off | `bookings.status = COMPLETED` |
| Finish trip / cancel offer | route `completed` / `cancelled`, waiting requests `CANCELLED` |

Reads (`driver_routes` of the driver plus `bookings` on them with the passenger's name, gender and rating) refresh every 15 seconds. Trip history and earnings are calculated from the last 7 days of completed routes with the shared cost rule; `final_price`, `wait_fee` and `payments` are not written by the app.

Limitations to close before production (D07): booking transitions and seat counts are client writes allowed by RLS, so they should move to `security definer` functions that validate each transition; recurring weekdays are not stored (the schema only has `is_recurring`, so recurring routes are treated as Monday–Friday); passenger ratings and insurance expiry have no table yet.

## Имэйлээр бүртгүүлэх ба баталгаажуулах

Апп одоогийн Supabase бүртгэлийг ашиглана. Имэйл баталгаажуулах шаардлагыг алгасахгүй. Бүртгэл үүсгэх болон захидал дахин хүсэхэд `emailRedirectTo`-г тухайн вэбийн `/auth/callback` хуудас руу заана. Expo Go болон утасны хувилбарт `expo-linking`-ийн үүсгэсэн аппын холбоосыг ашиглана.

Supabase-ийн **Authentication → URL Configuration** хэсэгт:

- **Site URL**-д аппын ашиглах үндсэн HTTPS хаягийг тохируулна.
- **Redirect URLs**-д урьдчилан харах болон нийтэд гаргасан хувилбар бүрийн `/auth/callback` хаягийг тус тус нэмнэ. Жишээ нь `https://zamdaa.dev.sea.maestroliving.app/auth/callback`.
- Өөрийн утасны build-д `zamdaa://auth/callback`, Expo Go-д тухайн хөгжүүлэлтийн сессийн холбоосыг зөвшөөрнө. Хөгжүүлэлтийн өргөн зөвшөөрлийг бодит орчинд ашиглахгүй.

Баталгаажуулах имэйл ирэхгүй байвал **Authentication → Email / SMTP Settings** болон Auth логийг шалгана. Анхдагч илгээгчийн хүлээн авагч, давтамжийн хязгаар захидал хүрэхэд нөлөөлж болно; бодит хэрэглэгчдэд илгээхэд Supabase дээр баталгаажсан өөрийн SMTP илгээгчийг тохируулна. Аппын нийтэд ил байдаг түлхүүр эдгээр удирдлагын тохиргоог өөрчилж чадахгүй. Илгээх хүсэлт амжилттай болсон нь хүлээн авагчийн шуудангийн хайрцагт хүрснийг батлахгүй.

Бүртгүүлсний дараах дэлгэц болон баталгаажаагүй бүртгэлээр нэвтрэх үед **Баталгаажуулах имэйл дахин авах** товч гарна. Дахин хүсэлт бүрийн дараа 60 секунд хүлээнэ. `/auth/callback` нь хуучин implicit холбоос, PKCE код болон `token_hash` холбоосыг шалгаж, Supabase-аас зөв сесс авсан үед нэвтрүүлнэ. Холбоосын нууц параметрийг браузерын хаягаас арилгана. Хүчингүй холбоосоор нэвтрүүлэхгүй; шинэ холбоос авах заавар харуулна.
