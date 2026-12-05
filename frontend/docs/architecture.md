# ADR-001 — Frontend prototype architecture

- Status: accepted (2026-12-05)
- Scope: Round 1 frontend prototype of MediLink BD (patient PWA/web incl. donor mode, pharmacy operations, institution blood network). No production backend.

## Context

The design lives in Figma (`IIBuN9buLWRTCKatPywJUd`): 19 logical screens, 29 primary frames, 42 linked state frames and a page of responsive / localisation / edge states. All three portals share one domain: pharmacy stock feeds patient search; patient orders appear in the pharmacy queue; patient blood requests are verified by the institution and answered by donors who are also patients. The repository previously contained documentation only, so there were no existing frontend conventions to preserve.

Reviewers must be able to run the whole demo from one URL with no server, database or credentials, switch roles, refresh, deep-link and see every portal react to every other portal.

## Options considered

| Option | For | Against |
|---|---|---|
| **A. One Next.js App Router app, route groups per portal** | One origin ⇒ one `localStorage` and `BroadcastChannel` for shared mock state; one design system; one build and one static deploy; simplest reviewer experience | Portal boundaries need discipline (handled by folder structure + lint-free imports from shared `domain/`) |
| B. Monorepo with three Next.js apps | Independent deploys and ownership | Separate origins cannot share `localStorage`/`BroadcastChannel`; same-origin base-path deployment needs a proxy; 3× builds; no benefit for a demo |
| C. One app plus internal packages (workspaces) | Future extraction is explicit | Package/build overhead now for no demonstrated benefit; the same separation is achieved with folders |

## Decision

**Option A — a single Next.js 16 App Router application in `frontend/`, exported as a fully static site (`output: "export"`, `trailingSlash: true`).**

Portals are top-level route segments (`/patient`, `/pharmacy`, `/institution`) each with its own layout/shell. Patient and donor are one portal (donor mode lives inside the patient app, as in Figma).

## Routes

| ID | Screen | Route |
|---|---|---|
| U01 | Home | `/patient/` |
| U02 | Medicine search | `/patient/medicines/?q=&variant=&qty=&radius=` (all optional) |
| U03 | Results (list + map) | `/patient/results/?variant=<variantId>&qty=<n>&radius=<2\|5\|10\|20>` |
| U04 | Pharmacy details | `/patient/pharmacy/?id=<pharmacyId>` |
| U05 | Checkout | `/patient/checkout/` |
| U06 | Orders | `/patient/orders/?id=<orderId>` |
| U07 | Blood request | `/patient/blood/request/` |
| U08 | Donor matching | `/patient/blood/match/?id=<requestId>` |
| U09 | Donor dashboard | `/patient/donor/` |
| U10 | Profile | `/patient/profile/` |
| P01–P06 | Pharmacy | `/pharmacy/`, `/pharmacy/pos/`, `/pharmacy/inventory/`, `/pharmacy/orders/`, `/pharmacy/procurement/`, `/pharmacy/analytics/` |
| I01–I03 | Institution | `/institution/`, `/institution/inventory/`, `/institution/requests/` |

U02 → U03 always sends `qty` as a whole number ≥ 1 in the variant's sale unit (2 strips of 10 → `qty=20`); `?qty=0` on U02 opens its invalid-quantity state. Helpers: `src/features/patient/routes.ts` (`searchHref`, `resultsHref`).

Entity IDs are passed as **query parameters, not dynamic segments**: a static export can only pre-render known `[id]` values, but orders and blood requests are created at runtime in the browser. Query routes are pre-rendered once and resolve any ID client-side, so direct loads and refreshes of newly created records work on any static host. Unknown IDs render a designed not-found state.

Responsive variants are one route per logical screen. Mobile (390) and web (1440) compositions are separate component trees selected by CSS breakpoints inside the same route, because the Figma web layouts are genuinely different compositions, not stretched mobile cards.

## Layering

```
src/
  app/                 routes + portal layouts (thin; compose features)
  components/
    ui/                design-system primitives from Figma page 03 (Button, Field, Chip, Badge, Table…)
    icons/             typed registry of the 74 Figma vector icons (currentColor)
    brand/             logo / symbol components using exported masters
    shell/             tab bar, web header, staff sidebar/top bar, demo role switcher
  features/<area>/     screen compositions and feature components (patient, pharmacy, institution)
  domain/
    types.ts           shared entities
    medicine/…         pure stock / reservation / order / POS / procurement rules
    blood/…            pure request / donor response / confirmation / recognition rules
  mock/
    seed.ts            deterministic seeded demo world (values taken from the Figma frames)
    api.ts             API-like async adapter (`MockApi`) — the seam for the future backend
  store/               Zustand store + persistence (versioned, validated, cross-tab sync)
  i18n/                EN / BN dictionaries and formatters
```

Presentation components never import fixtures. They read derived selectors from the store and call domain actions. All state transitions are pure functions `(state, action) → result | error` in `domain/`, unit-tested in isolation, and guarded against duplicates (idempotency keys, explicit allowed-transition tables).

## Shared state and persistence

- One Zustand store holds the whole demo world (`DemoState`), seeded deterministically from `mock/seed.ts`.
- Persisted to `localStorage` under a versioned key. On load the payload is schema-checked; corrupt or outdated payloads fall back to the seed (and are reported to the console, never crash the UI).
- Hydration-safe: the server-rendered/static HTML renders the seed; the persisted state is applied after mount, behind a `hydrated` flag where it would otherwise flash.
- Cross-tab sync through the `storage` event, so a pharmacy tab and a patient tab stay consistent.
- Every mutation goes through one `dispatch(action)` that applies a pure domain transition atomically; the store never partially updates.
- "Reset demo" restores the seed atomically for all roles.
- Time is injectable (`clock`) so tests and screenshots are deterministic.

## Future backend extraction

`mock/api.ts` exposes an async, API-shaped interface (`searchStock`, `createOrder`, `transitionOrder`, `postSale`, `createBloodRequest`, `verifyRequest`, `respondToRequest`, `confirmDonation`, …) whose request/response types live in `domain/types.ts`. A future backend replaces the mock implementation with HTTP calls; the domain rules move server-side and the UI is unchanged.

## Deployment shape

`npm run build` writes a static site to `frontend/out/`. Any static host works (`npm start` serves it locally on port 3000). No environment variables, secrets, API keys, remote databases or paid services are required at build or run time. Maps use a lazily loaded Leaflet/OpenStreetMap tile layer (`NEXT_PUBLIC_MAP_TILE_URL` is optional; tiles are never cached by the service worker) with a bundled OSM-derived reference image as the offline fallback and for map snippets.

## Consequences

- Simple, single-origin demo with reliable cross-portal synchronisation.
- No server features (route handlers, ISR, middleware); none are needed.
- Portal separation is by convention and folder boundaries rather than package boundaries.
