# Permanent Coding Rules

- Source identifiers and commits are in English; user-facing content is natural Mongolian.
- The MVP is Expo Go-compatible. Native-only features require a working fallback.
- React Native screens remain thin composition roots; business rules live in `packages/domain` or server-side services.
- Use strict TypeScript and prohibit `any`.
- Do not add real identity, payment, SMS, SOS, or credential integrations in demo mode.
- All authoritative fares, payments, booking transitions, and impact calculations belong on the server in production.
- Demo fixtures and adapters stay outside screen components.
- Preserve accessible touch targets, SafeAreaView, loading/empty/error states, and centralized design tokens.
- Run lint, typecheck, tests, and relevant Expo checks before declaring a phase complete.
