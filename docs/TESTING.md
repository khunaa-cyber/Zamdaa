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

## Manual Expo Go smoke test

1. Open the QR code and confirm the home screen appears after the splash.
2. Enter text locations, open `Нүүр → Такси хайх`, and confirm the published Supabase route appears with the `Supabase live data` label.
3. Complete `Хүсэлт илгээх → Аялал дуусгах → Төлбөр → Баримт`. Confirm these remain visibly marked as demo operations.
4. Tap the top-right profile icon, choose `Жолооч болох`, complete all five demo checks, publish a route, accept the request, advance through PIN and completion, then inspect earnings.
5. Switch roles and reset the demo in `Профайл`.
6. Repeat at narrow and large phone sizes, with a screen reader if available.

## Remaining test work

React Native Testing Library screen tests and physical Android/iOS evidence are not yet automated. Playwright begins after the web application exists.
