# Decision Log

- **D01 — Mobile MVP first:** deliver a coherent Expo Go flow before production integrations or the web dashboard.
- **D02 — Modular monolith:** keep domain rules framework-independent and plan one authenticated backend rather than microservices.
- **D03 — SDK 58 splash auto-hide:** remove unmatched manual splash prevention; SDK 58 auto-hides when the root content is ready.
- **D04 — Stylized map fallback:** use a cross-platform illustrated map in Expo Go and preserve a production adapter seam for React Native Maps/OSRM.
- **D05 — Local demo state:** Zustand stores flow state; fixtures and service adapters remain outside screens. No cross-device claims.
- **D06 — Query ownership:** TanStack Query owns asynchronous driver results and loading/error/empty state.
- **D07 — Server authority:** pricing, payments, booking transitions, PIN generation, seat reservation, refunds, and final impact records move to server transactions in production.
- **D08 — Explicit simulations:** payment, QPay QR, KYC, phone, SMS, share, and SOS interactions are labeled demo and do not perform external actions.
- **D09 — Google route preview:** use `react-native-maps` with the Google provider on native, Places API (New) for search, and Routes API for traffic-aware distance. Direct public-key web-service calls are demo-only; production uses an authenticated server proxy.
