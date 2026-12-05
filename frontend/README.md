# MediLink BD — frontend prototype

A working, fully client-side prototype of MediLink BD built against the Figma design reference: a **patient app** (medicine discovery, checkout and orders, blood requests, donor mode, profile), a **pharmacy portal** (dashboard, POS, inventory, online orders, procurement, analytics and plan) and an **institution portal** (blood bank dashboard, blood inventory, request verification and donation confirmation). This deployed frontend is the primary prototype; the Figma file is kept as a secondary design reference.

**Live demo:** https://medilink.cseju.cloud/ · **Source:** https://github.com/A7reus/MediLink-BD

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
- `src/components/map/` — live map engine (Leaflet + supercluster), lazy-loaded only on map screens; see **Maps** below.

More: [`docs/architecture.md`](docs/architecture.md), [`docs/conventions.md`](docs/conventions.md), [`docs/figma-inventory.md`](docs/figma-inventory.md), [`docs/IMPLEMENTATION_CHECKLIST.md`](docs/IMPLEMENTATION_CHECKLIST.md).

## Maps

- **Provider:** OpenStreetMap standard tiles by default (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) with a visible **© OpenStreetMap contributors** credit. Override with `NEXT_PUBLIC_MAP_TILE_URL` (an http(s) template containing `{z}`, `{x}`, `{y}`) and `NEXT_PUBLIC_MAP_TILE_ATTRIBUTION` (extra credit text, shown next to the OSM credit). Invalid templates fall back to OSM.
- **Tile policy:** tiles are requested only for the visible view (small keep-buffer), are **never cached** by the service worker, and nothing bulk-downloads or prefetches them. Public OSM tiles have **no SLA** and a [usage policy](https://operations.osmfoundation.org/policies/tiles/); use your own or a commercial tile provider for real traffic. Automated tests mock every tile request.
- **Fallbacks:** offline or tile failure → a labelled message with Retry, and every map screen keeps its list equivalent (results list, donor-area list). Geolocation is optional: the default is a fixed **demo location near JU, Savar**; a denied or unavailable device location keeps the demo location and says so.
- **Data:** pharmacies, facilities and donor areas are **fictional demo records placed on real coordinates** around Savar–Dhamrai–Dhaka (30 pharmacies, 7 facilities, 16 donor-area cells, 50 donors). Distances are **aerial (straight-line) approximations**, labelled "≈ x km aerial", not routes; "Directions" opens OpenStreetMap externally. Donors never have their own coordinates: the blood map shows only coarse donor areas with counts, after facility verification.
- **Blood "Demo controls":** the request-matching screen has a collapsible, clearly labelled *Demo controls* panel that steps the facility and simulated volunteers (verify, next volunteer responds, simulate a withdrawal, confirm a donation) through the same mock-API actions as the institution portal and donor app — or follow the link inside it to verify from the institution portal.

## Keyboard and motion

- **POS shortcuts:** `F2` or `/` focus search · `↑`/`↓` + `Enter` pick a result · `+`/`−` (or `↑`/`↓`) change the focused cart line · `F9` or `Ctrl/⌘ + Enter` complete the sale · `Esc` clear the cart (asks first).
- **Maps:** pins and clusters are buttons (`Tab`, `Enter`/`Space` selects; a cluster zooms to its members); zoom, fit, recenter and locate are keyboard-reachable controls; arrow keys pan the focused map.
- **Reduced motion:** with the OS "reduce motion" setting every transition, count-up and camera move becomes instant (duration tokens drop to 0 ms); nothing depends on animation to be understood.

## Quality

```bash
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm run format:check # Prettier
npm test             # Vitest unit/component tests
npm run build && npm run test:e2e   # Playwright (Chromium desktop 1440 + mobile 390) against the static build
```

The e2e suite includes `e2e/a11y.spec.ts` (axe-core, WCAG 2 A/AA, every primary route). Audit results, performance measurements and before/after screenshots: [`docs/UX_UPGRADE_CHECKLIST.md`](docs/UX_UPGRADE_CHECKLIST.md#final-audit).

## Known limitations

- Demo only: no accounts, payments, real prescriptions or real locations. Prescription uploads use bundled sample files.
- Map positions are real coordinates but the places are fictional; distances are aerial, not travel routes, and there is no routing or ETA.
- Live tiles need a network connection and depend on the public OSM tile service (no SLA); offline, maps show a labelled fallback and the list views keep working.
- The pharmacy directions sheet shows the pharmacy on the map and links out to OpenStreetMap; it does not draw a You → pharmacy line.
- Charts and forecasts in the pharmacy analytics are simulated and labelled as such.
- Times use the real clock, so they differ from the fixed times shown in Figma frames.
