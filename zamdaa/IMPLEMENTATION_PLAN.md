# Implementation Plan

## Phase 0 — Repository audit and startup — complete

Acceptance: Expo Router starts a functional Zamdaa home screen. SDK 58 splash handling no longer calls `preventAutoHideAsync` without a matching hide. Strict TypeScript, lint, Vitest, and workspace scripts are configured.

## Phase 1 — Design system and navigation — complete

Acceptance: centralized tokens, safe-area/keyboard containers, accessible buttons and inputs, route map fallback, bottom navigation, role switching, and reusable fare/impact/PIN/state components are connected.

## Phase 2 — Domain engines — complete for mobile MVP

Acceptance: shared and segmented pricing, waiting fees, fare adjustment idempotency, CO₂ counterfactuals, matching, booking transitions, seat reservation, and payment callback idempotency are pure and covered by unit tests.

## Phase 3 — Functional demo flows — complete

Acceptance: passenger search → match → active ride → payment → receipt/impact and driver onboarding → publish → request → PIN/status → earnings flows work with synthetic data.

## Phase 4 — Database and backend — not implemented

Acceptance: Supabase migrations, RLS, Auth, private Realtime, server adapters, atomic transactions, and typed API endpoints run against a configured environment.

## Phase 5 — Web dashboard and analytics — not implemented

Acceptance: Next.js public site/admin dashboard and 10,000-iteration Monte Carlo analysis report P10/P50/P90 and target probability without fabricating pilot results.

## Phase 6 — Quality assurance — in progress

Completed: lint, strict typecheck, domain tests, Expo Doctor, and web export. Remaining: React Native Testing Library screen tests, physical Android/iOS Expo Go walkthrough, accessibility audit, and Playwright after the web application exists.
