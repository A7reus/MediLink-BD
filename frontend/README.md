# MediLink BD — frontend prototype

A working, fully client-side prototype of MediLink BD built 1:1 from the Figma file: a **patient app** (medicine discovery, checkout and orders, blood requests, donor mode, profile), a **pharmacy portal** (dashboard, POS, inventory, online orders, procurement, analytics and plan) and an **institution portal** (blood bank dashboard, blood inventory, request verification and donation confirmation).

There is **no backend**. All three portals share one persistent demo state in the browser, so an action in one portal shows up in the others — even across tabs.

> All pharmacies, stock, prices, donors and people are demo data. MediLink BD does not give medical advice.

## Quick start

Requires Node.js 20+.

```bash
cd frontend
npm ci
npm run dev          # http://localhost:3000 (redirects to /patient/)
```

Production build (static export to `out/`, deployable to any static host):

```bash
npm run build
npm start            # serves out/ on http://localhost:3000
```

## Demo tour (cross-portal)

Use the **Demo role** switcher (bottom-left on desktop, header chip on mobile) to move between portals; state is kept.

1. **Patient → find medicine:** Home → search "paracitamol 500" (typo is corrected), 20 tablets → results list/map → Riverside Pharmacy → reserve with courier + cash on delivery → order tracking.
2. **Pharmacy → fulfil it:** Online orders → accept → dispatch → complete. The patient's order updates live; Riverside stock on hand drops once.
3. **Pharmacy → POS / procurement:** sell at the POS (reserved and expired stock can't be sold), receive a purchase order — patient availability updates immediately.
4. **Patient → request blood:** Blood → B+ red cells, 2 units, Savar Health Centre → review → submit. The request waits for facility verification; nothing is broadcast yet.
5. **Institution → verify:** Requests → REQ → verify → eligible B+ donors nearby are notified; simulated volunteers respond. Confirm donations → the patient's progress goes 1/2 → 2/2 fulfilled.
6. **Patient → donor mode:** accept / withdraw verified requests; recognition is credited once per confirmed donation.
7. **Profile → Reset demo** restores the seed for every portal.

Language: switch **EN / বাং** in the header (Bangla uses Bangla digits). The app is an installable **PWA** and keeps working offline after the first visit.

## Routes

| ID | Screen | Route |
|---|---|---|
| U01 | Home | `/patient/` |
| U02 | Medicine search | `/patient/medicines/` |
| U03 | Results (list + map) | `/patient/results/?variant=&qty=&radius=` |
| U04 | Pharmacy details | `/patient/pharmacy/?id=` |
| U05 | Checkout | `/patient/checkout/?pharmacy=&variant=&qty=&fulfilment=` |
| U06 | Orders | `/patient/orders/` · `/patient/orders/?id=` |
| U07 | Blood request | `/patient/blood/request/` |
| U08 | Request matching | `/patient/blood/match/?id=` |
| U09 | Donor mode | `/patient/donor/` |
| U10 | Profile | `/patient/profile/` |
| P01–P06 | Pharmacy | `/pharmacy/` · `pos/` · `inventory/` · `orders/` · `procurement/` · `analytics/` |
| I01–I03 | Institution | `/institution/` · `inventory/` · `requests/` |
| — | Component reference (dev) | `/dev/components/` |

## Architecture

- **Next.js 16 App Router**, static export (`output: "export"`, `trailingSlash`), React 19, TypeScript strict, Tailwind CSS v4 with the Figma variables as `--ml-*` tokens, Zustand.
- `src/domain/` — pure business rules (`(state, input, {now}) → Result`): stock (available = sellable on hand − active holds; one hold per order; consumed or released exactly once; FEFO), orders, POS, procurement, blood requests (no broadcast before verification; acceptances are commitments, confirmations are units; units never exceed the request; recognition credited once).
- `src/mock/` — Figma-consistent seed data and an async mock API (simulated latency) — the seam for a real backend.
- `src/store/` — versioned `localStorage` persistence with validation and safe reseed, cross-tab sync, 1 s ticker for hold/request expiry and simulated volunteers.
- `src/components/` — Figma primitives (74 Figma icons, no third-party icon sets), portal shells; `src/features/` — screens; `src/i18n/` — typed EN/BN dictionaries.
- Maps use a bundled OpenStreetMap-derived image of Savar–Dhamrai with **© OpenStreetMap contributors** attribution; donor locations are only ever shown as approximate zones.

More: [`docs/architecture.md`](docs/architecture.md), [`docs/conventions.md`](docs/conventions.md), [`docs/figma-inventory.md`](docs/figma-inventory.md), [`docs/IMPLEMENTATION_CHECKLIST.md`](docs/IMPLEMENTATION_CHECKLIST.md).

## Quality

```bash
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm run format:check # Prettier
npm test             # Vitest unit/component tests
npm run build && npm run test:e2e   # Playwright (Chromium desktop 1440 + mobile 390) against the static build
```

## Known limitations

- Demo only: no accounts, payments, real prescriptions or real locations. Prescription uploads use bundled sample files.
- Distances and map pins are synthetic positions on a static map image; there is no live map tiles or geolocation.
- Charts and forecasts in the pharmacy analytics are simulated and labelled as such.
- Times use the real clock, so they differ from the fixed times shown in Figma frames.
