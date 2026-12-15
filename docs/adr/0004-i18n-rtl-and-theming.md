# ADR 0004: English and Arabic (RTL) and dark mode from day one

Status: accepted

## Context

The reference app ships English and Arabic and a dark mode. Retrofitting right-to-left layout and
theming into finished screens is expensive and error-prone.

## Decision

- All user-facing text goes through i18next (`en`, `ar`). A unit test fails if the two files differ in keys.
- Layout uses logical properties (`start`/`end`, `flexDirection: 'row'`) so it mirrors under RTL.
- All colours, sizes and fonts come from `apps/mobile/src/theme/tokens.ts`; no hard-coded styles in screens.
- Direction is applied at startup and needs an app restart after a language switch (a React Native rule);
  the settings screen explains this in Phase 1.

## Consequences

- Every new screen is built and checked in LTR/RTL and light/dark.
- Arabic strings need review by a native speaker before launch (current ones are a first draft).
- An Arabic-capable font (the current Latin font has no Arabic glyphs, so the system font is the fallback) is chosen in Phase 1.
