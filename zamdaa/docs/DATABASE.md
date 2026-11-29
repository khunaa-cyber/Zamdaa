# Database Design — Planned

The planned Supabase/PostgreSQL schema includes profiles, routes, bookings, payments, ride verification, safety, impact, notification, and audit tables. PostGIS LineString route geometry and spatial indexes are required for route matching.

Authoritative price and payment fields are server-writable only. RLS must enforce ownership and role authorization. Atomic seat reservation is required. GPS records have a 30-day retention policy; pg_cron or a documented scheduled cleanup job is required when pg_cron is unavailable.

No production migration is claimed as deployed in this MVP. The demo app uses in-memory/synthetic state only.
