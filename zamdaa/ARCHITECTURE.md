# Zamdaa Architecture

## Scope

The current deliverable is an Expo Go-compatible mobile MVP. It uses a modular-monolith boundary: presentation composes application state and domain rules, while production infrastructure remains behind future server adapters.

## Modules

- `src/app` — Expo Router screens and navigation composition only.
- `src/components/ui` — reusable, accessible React Native presentation components.
- `src/features/demo` — synthetic fixtures, local-only store, and demo adapters.
- `src/theme` — centralized colors, spacing, radius, typography, icon, and shadow tokens.
- `packages/domain` — framework-independent pricing, CO₂, matching, booking, seat, and idempotency rules.
- `docs` — API, database, testing, and decision records.

Dependency direction:

```text
Screens → UI components / demo application state → Domain
Future server infrastructure → Domain
```

Domain code cannot import React, Expo, Zustand, Supabase, or platform APIs.

## Demo and production boundaries

Demo mode is explicit and uses only synthetic data. QPay, KYC, SMS, SOS, GPS, and cross-device realtime behavior are simulated and never presented as real integrations. Production fares, booking transitions, payment confirmation, impact records, PIN generation, and seat reservation must execute on an authenticated server transaction.

The stylized `RouteMap` is the Expo Go fallback and visual reference implementation. A production map adapter can replace it with `react-native-maps` and OSRM without changing domain code.

## State and data

Zustand holds ephemeral demo flow state. TanStack Query owns asynchronous demo driver lookup and its loading/error/empty states. React Hook Form and Zod validate user-entered route data. No sensitive data is persisted in demo mode.

## Future backend

Phase 4 adds Next.js Route Handlers, Supabase Auth/PostgreSQL/PostGIS, RLS, atomic seat reservation, private Realtime channels, versioned migrations, and adapters for routing, payment, identity, notifications, SMS, and emergency messaging.
