# Zamdaa Architecture

## Selected style
Zamdaa uses a modular monolith for both MVP phases and future scaling. The mobile app is a presentation client; domain engines are framework-independent; infrastructure adapters isolate Supabase, maps, routing, and payment providers.

## Mobile modules
- `src/app`: Expo Router screens.
- `src/components`: reusable UI and route-level shared components.
- `src/features`: feature state and demo fixtures/adapters.
- `src/theme`: centralized design tokens.
- `packages/domain`: pricing, CO2, matching, and booking rules.

## Demo mode
Demo mode uses Zustand and dedicated fixtures. It performs no cross-device synchronization and does not require Supabase credentials.

## Production direction
Next.js Route Handlers and Supabase remain the intended modular backend. External services use adapter interfaces. PostgreSQL/PostGIS stores routes and spatial data. Realtime channels provide booking and location updates under authorization.

## Security boundaries
Mobile and web clients never receive service-role credentials. Authoritative price, payment, KYC, and impact writes require server-side validation and RLS. GPS is location-consent gated and scheduled for 30-day deletion.
