# Замдаа Mobile MVP

Улаанбаатарын зорчигч, ижил чиглэлд явж буй жолоочийг холбох Expo Go-compatible зардал хуваалцах демо апп.

## Implemented demo flows

- Зорчигч: маршрут хайх, жолооч сонгох, идэвхтэй аялал/PIN, демо төлбөр, баримт ба CO₂ асуулга.
- Жолооч: 5 алхамт демо KYC, маршрут нийтлэх, 15 секундийн хүсэлт, booking state progression, орлогын тойм.
- Shared domain: fare cap, segmented pricing, adjustments, CO₂ counterfactuals, deterministic matching, booking/seat/payment idempotency.

All user data is synthetic. Demo QPay, KYC, SMS, SOS, location, and payment actions do not contact external services or synchronize across devices.

## Run

```bash
npm install
npx expo start
```

If LAN discovery is unavailable:

```bash
npx expo start --tunnel
```

Open the QR code with Expo Go. The application uses Expo SDK 58 and Expo Router routes under `src/app`.

Google place search and real route distance require API configuration. See [docs/MAPS.md](./docs/MAPS.md).

## Quality checks

```bash
npm run lint
npm run typecheck
npm run test
npx expo-doctor
npm run build
```

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md), [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md), and `docs/`. Production Supabase/PostGIS, authenticated API endpoints, private Realtime, web dashboard, and Monte Carlo analytics remain later phases and are not claimed as operational.
