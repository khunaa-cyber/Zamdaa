# Testing

## Automated checks

```bash
npm run lint
npm run typecheck
npm run test
npx expo-doctor
npm run build
```

Domain tests cover one/multiple passengers, fare rounding and cap, waiting fees, segmented routes, refund idempotency, every counterfactual class, negative impact, shared-trip deduplication, direction/seats/approval/detour/time/preferences, booking transitions, seat capacity, and payment callback idempotency.

## Main flow and demo-data tests

- `src/features/passenger/__tests__/main-flow.test.ts` walks the passenger's path on the functions the screens call: destination preview, route and estimated fare, matching drivers, the `request_ride` call (server mocked), the driver accepting, payment and the receipt's CO₂. It does not render screens: there is no React Native test renderer in the project yet.
- `src/features/demo/__tests__/demo-guard.test.ts` fails when a screen or component imports made-up data (demo drivers, places, trips, the demo start position) without a gate that keeps it to demo mode, when a gate is removed, or when database code imports demo data. `demo-guard-production.test.ts` checks that a production build cannot enter demo mode and reads live drivers when the backend is configured.
- `booking-status.test.ts` covers the home screen's request card; `src/features/ui/__tests__/errors.test.ts` the plain error messages.

Demo data runs only in development or with `EXPO_PUBLIC_ALLOW_DEMO=true` (`src/features/demo/guard.ts`).

## Manual Expo Go smoke test

1. Open the QR code and confirm the home screen appears after the splash.
2. Enter text locations, open `Нүүр → Такси хайх`, and confirm the published Supabase route appears with the `Supabase live data` label.
3. Complete `Хүсэлт илгээх → Аялал дуусгах → Төлбөр → Баримт`. Confirm these remain visibly marked as demo operations.
4. Tap the top-right profile icon, choose `Жолооч болох`, complete all five demo checks, publish a route, accept the request, advance through PIN and completion, then inspect earnings.
5. Switch roles and reset the demo in `Профайл`.
6. Repeat at narrow and large phone sizes, with a screen reader if available.

## Remaining test work

React Native Testing Library screen tests and physical Android/iOS evidence are not yet automated. Playwright begins after the web application exists.

## Бүртгэл ба баталгаажуулалтын шалгалт

1. Шинэ хаягаар бүртгүүлж, баталгаажуулах тайлбар болон дахин имэйл авах товчийг шалгана.
2. Захидал ирэхгүй үед дахин авах хүсэлт явуулж, 60 секундын завсарлага болон хүргэлтийн алдааны тайлбарыг шалгана.
3. Баталгаажаагүй бүртгэлээр нэвтрэхэд дахин холбоос авах боломж гарч, нэвтэрсэн төлөвт орохгүйг шалгана.
4. Ирсэн захидлын хамгийн сүүлийн холбоосыг нээж, сесс баталгаажсаны дараа нүүр хуудас руу орж байгааг шалгана. Дахин ачаалахад нэвтрэлт хадгалагдсан байна.
5. Гарч, имэйл болон нууц үгээрээ дахин нэвтэрнэ.
6. `/auth/callback#error=access_denied&error_code=otp_expired` хаягаар хугацаа дууссан холбоосын тайлбар гарч, нэвтрэх хуудас руу буцаж болдгийг шалгана.
7. Expo Go дээр апп хаалттай болон нээлттэй үед зөвшөөрөгдсөн баталгаажуулах холбоосыг нээж туршина.

Автомат тест нь холбоосын төрөл, дутуу/хугацаа дууссан баталгаа, давхар код солилцох хүсэлт, имэйлийн илгээх алдаа, баталгаажаагүй бүртгэл, нэвтрэх сессийн төлөвийг хамарна. Бодит захидал шуудангийн хайрцагт хүрэх болон утасны холбоосыг бодит төхөөрөмжөөр тусад нь баталгаажуулна.
