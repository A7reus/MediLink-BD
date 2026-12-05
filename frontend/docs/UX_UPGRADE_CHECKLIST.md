# MediLink BD — UX, motion and live map upgrade checklist

Source brief: `frontend/docs/MediLink_BD_UX_Motion_Map_Upgrade.md` (local) and `docs/GIT_RULE.md`. Frontend only: no backend, no Figma edits. Status: `todo` · `doing` · `done` · `blocked`. Each feature ships as its own branch → PR → merge → cleanup; the ledger at the end records them.

## Baseline findings (2026-12-05, main `d8b6d46`)

- **Maps are not real maps.** All maps (U03 results, U04 pharmacy snippet, U08 blood matching, U01 map card) render one bundled image, `public/maps/osm-savar-dhamrai-muted.png` (1536², OSM-derived), with a hand-written pan/zoom (`src/features/patient/discovery/map-geo.ts`) and pins positioned in image pixels (`Pharmacy.map {x,y}`). There are no geographic coordinates, tiles, clustering or real camera.
- **Demo geography is thin.** There are 6 pharmacies (no lat/lng), about 11 medicine variants, a small donor pool described only by `distanceKm` + `zone` (N/E/S/W), and 1 institution (`inst-savar`). Distances are hard-coded, not computed.
- **No motion system.** The only motion rule is a global `prefers-reduced-motion` override in `globals.css`. Sheets, dialogs, toasts, route changes, list changes and value changes mostly appear instantly; transitions are ad hoc per component.
- **Service worker:** it caches same-origin pages and static assets only and ignores cross-origin requests, so OSM tiles will not be cached by the PWA (keep it that way).
- **Strengths to preserve:** Figma-matched layouts (86 frames, polished in PRs #11, #17–#21), EN/BN, shared persisted store with cross-tab sync, domain invariants (holds, once-only consumption, verification before broadcast), and 194 e2e + 163 unit tests.

## U1 · UX audit and motion foundation — `feature/ux-audit-and-motion-foundation`

- [x] Baseline screenshots of the primary routes at 390×844 and 1440×1024 (34 images, kept outside the repo: `scratchpad/shots/baseline-<route>-{390,1440}.png`)
- [x] Motion tokens: durations (press 120, select 180, card/toast 220, route 240, sheet/dialog 300, camera 500, data 300 ms) and easings (out, in, in-out, restrained spring) as CSS custom properties + TS constants
- [x] Motion primitives: press feedback for Button/IconButton/Chip; shared-indicator SegmentedControl/Tabs/TabBar; Sheet/Dialog/Drawer enter and exit (anchored, focus-safe); Toast enter/exit; route content transition (patient push/pop, staff content-only); list insert/remove helper; animated number for changing values
- [x] `prefers-reduced-motion` respected by every primitive (static feedback retained) plus a hook for JS motion
- [x] Acceptance: transform/opacity only, no layout thrash, no navigation blocking, existing e2e green, no new animation library unless justified (CSS-first)

## U2 · Live OSM map engine — `feature/live-osm-map-engine`

- [x] One renderer: Leaflet (+ React integration compatible with React 19 / Next 16), lazy-loaded client-only, with reserved layout and no SSR
- [x] Configurable tile provider (default `https://tile.openstreetmap.org/{z}/{x}/{y}.png`, maxZoom 19), linked `© OpenStreetMap contributors` attribution visible above sheets and overlays, no prefetching or bulk loads, SW excludes tiles
- [x] Reusable `GeoMap` API: markers layer (custom HTML pins from existing icons), clusters, circles/zones, selected marker, controlled camera (`flyTo`/`fitBounds` on intent only, user-interruptible), padding for overlays and sheets
- [x] Controls: zoom ±, fit-to-results, recenter, search-this-area trigger, explicit "use my location" (demo default near JU/Savar 23.88, 90.27; denial or failure keeps demo location with feedback)
- [x] States: loading, tile error + retry, offline → list-only; a map failure never blocks a flow; the static image is only an explicitly labelled fallback
- [x] Lifecycle: one instance per mount, Strict Mode safe, cleanup on unmount, resize/rotation `invalidateSize`, camera preserved across detail open/close
- [x] Tests: unit for camera/geo helpers; e2e with mocked tile route (no real OSM in CI); one manual real-tile smoke test in a normal browser

## U3 · Expanded geographic demo data — `feature/expanded-geographic-demo-data`

- [x] Real lat/lng for every pharmacy, facility and donor zone (Savar, JU, Dhamrai, Ashulia, Hemayetpur, Nabinagar…); fictional names; marked as demo data
- [x] 24–36 pharmacies (existing 6 ids kept), 5–8 facilities (existing `inst-savar` kept), 40–60 synthetic donors (existing ids and scenarios kept), 20–30 catalog medicines with varied stock, price, freshness, hours, delivery/pickup
- [x] Haversine distance from coordinates labelled "approx. aerial distance"; distances computed, not hard-coded; any ETA labelled simulated
- [x] Core searches still include full match, partial, out-of-stock, nearby and distant delivery
- [x] Donors exposed only as coarse zones/aggregates; no precise donor pins or paths
- [x] Same shared store, schema version bump + safe reseed, deterministic reset; unit tests for distances, radius filters and counts; existing scenario tests updated

## U4 · Pharmacy map discovery UX — `feature/pharmacy-map-discovery-ux`

- [x] U03 results use `GeoMap`: branded pins showing full, limited, unavailable and selected via shape/icon/text and colour; clusters at low zoom
- [x] List ⇄ marker sync: selecting a row highlights and gently reveals its marker; selecting a marker highlights its row and shows a compact preview (name, requested/available, price, approx. distance, update age, pickup/delivery, shortfall); explicit CTA to open details
- [x] Desktop split view with the map always visible; mobile map-first with a snap-point bottom sheet (peek/half/full) and an accessible snap control; map padding accounts for sheet height
- [x] Filters (radius, quantity, availability, delivery, sort) update map and list together; search-this-area after panning; recenter/fit only on request or new search
- [x] U04 pharmacy details mini-map uses `GeoMap` (tap-to-move shield, "Open in map"); U01 home has no map image, only a "View on map" link, so nothing to replace
- [x] Scroll, selection and camera preserved across list/map switch and return from details; e2e updated

## U5 · Blood matching map UX — `feature/blood-matching-map-ux`

- [x] U08 map centred on the selected fictional facility, radius control (2/5/10/20 km), aggregate donor zones with legend, counts from real eligibility × distance
- [x] In-place lifecycle: submitted → pending verification → searching → responses → fulfilled / no match / cancelled, with request ID and details preserved
- [x] Calm active-matching cue (single expanding ring or brief sweep, stops on terminal states, reduced-motion static); explicit status text and counts
- [x] Deterministic simulated responses plus a clearly labelled demo control to advance them; no duplicate acceptance; timers cleared on reset or terminal states
- [x] Response cards, units progress and timeline animate in place; acceptance ≠ fulfilment; success highlights the meeting facility; honest no-match state with expand radius / retry / contact facility
- [x] Donor and institution views stay in sync, with accessible announcements; e2e updated

## U6 · Patient workflow motion — `feature/patient-workflow-motion`

- [x] Home/search: focus feedback, suggestions open in place on the search screen (home's bar hands off to it), recent searches actionable and dismissible, keyboard-navigable autocomplete, debounced filtering
- [x] Quantity stepper feedback, inline validation, clear/reset, no-match recovery
- [x] Checkout: immediate totals, stock revalidation feedback, pickup/delivery transition, Rx upload states, pending/disabled submit (no double submit), confirmation summary
- [x] Orders: status/timeline changes animate in place; safe cancel/retry
- [x] Donor/profile: availability toggle feedback, expandable request cards, recognition updates with subtle motion, confirmed demo reset
- [x] Mobile push/pop transitions and stable tab bar indicator; e2e green

## U7 · Staff workflow UX — `feature/staff-workflow-ux`

- [x] POS: keyboard-first search and scan simulation, instant cart insert/qty change, stable totals, clear stock failures, receipt transition (fast, no cinematic motion)
- [x] Inventory: changed stock values highlight subtly, preserved scroll/selection, predictable filter/sort, adjustment feedback
- [x] Online orders: action feedback and queue transitions; patient tracking reflects changes
- [x] Procurement: clear supplier comparison, confirmation and receipt (no duplicate receipt)
- [x] Analytics/plan: restrained chart value transitions, tabular numbers, responsive tooltips
- [x] Institution: indicators update without layout jumps; verify/reject/confirm feedback; inventory adjustment confirmation

## U8 · Regression and final polish — `feature/ux-regression-and-final-polish`

- [x] Real-browser QA at 360/390/430/768/1024/1440, touch/drag where possible, before/after screenshots at 390×844 and 1440×1024
- [x] Keyboard, focus, contrast, touch targets, EN/BN, reduced motion, back/forward, reset, rapid taps, repeated role switching, tile failure, permission denial
- [x] Performance: bundle impact of map code (lazy), long tasks during map/animation, layout shift; observed numbers recorded
- [x] Docs: README map/provider notes, limitations; final build + full test suite; deploy-ready

## Definition of done

- [x] Every primary route and edge state audited; core workflows and branding preserved
- [x] Every relevant map is a real interactive basemap; tiles load in a normal browser; pan/zoom work; attribution visible
- [x] Expanded deterministic demo data, clearly fictional
- [x] Map/list selection, clusters, search-this-area, filters, recenter and mobile sheet coherent; camera never fights the user
- [x] Blood matching changes in place, respects verification and confirmation, handles no-match/withdrawal, coarse donor zones only
- [x] Cross-portal state consistent across refresh, reset and rapid interactions
- [x] Feedback immediate and purposeful; staff flows fast; reduced motion works
- [x] Responsive screenshots, a11y checks, browser tests, lint/typecheck/unit/build pass (or limitations documented)
- [x] All features merged via PRs and branches cleaned up (#23–#30, merge commits, see ledger)
- [x] Final report with before/after screenshots, provider choice, fixture counts, routes, scenarios, performance, PR links, limitations (see Final audit and below)

## Final audit

U8, 2026-12-05, on main `89a3218` + this branch. Static production export (`npm run build`), served locally, Chromium only (desktop 1440×1024 and mobile emulation). Every OSM tile was mocked in automated runs; real tiles were loaded once per map screen by hand.

### Fixed in U8

| Issue (reported by) | Fix |
|---|---|
| Results map, mobile: the "Demo location" chip touched the List/Map toggle at 360 px, the zoom "+" sat under it, and the "20 km" ring label was hidden behind the header (U4) | The overlay (back, summary, List/Map) is measured and used as the map's top inset, so the chip, controls, camera fits and pin reveal all start below it. Ring labels slide below the inset and the chip when the ring's north edge is hidden. |
| Blood match, mobile: the donor-area text list made the sheet long (U5) | It is collapsed behind a "Show N areas" disclosure (`aria-expanded`, BN too) and always shown from `lg`. It stays the map's text equivalent. |
| Blood match: the "Demo: switch to Institution" link duplicated the Demo controls panel (U5) | The standalone link is removed. The cross-portal link now sits inside the Demo controls panel. |
| Pharmacy directions sheet lost the dashed You → pharmacy line (U4) | Not re-added; no `GeoLine` primitive. The sheet shows the pharmacy pin and an external OpenStreetMap link, and states aerial distance. Recorded as a limitation. |
| axe: label-in-name (WCAG 2.5.3) on the demo role chip, staff site switcher, staff nav items with counts and home/header location buttons | Accessible names now contain the visible text: role chip "Demo · Patient. Switch role"; the site switcher and nav counts are named from their content plus sr-only text. |
| axe: contrast (1.4.3), 3.06:1 `--ml-text-disabled` on out-of-stock POS rows and the pharmacy card meta, 2.0:1 on the faded Rx pill, 4.43:1 on unearned donor badges | Out-of-stock text uses the tertiary token (≈5:1). The Rx pill is no longer faded. Unearned badge titles use the secondary token. |
| axe: `definition-list` on the results query summary (Edit button inside `<dl>`); `scrollable-region-focusable` on the analytics top-sellers table at 390 px | The `<dl>` holds only the term/value pairs. The scroller is a labelled, focusable region and gets the global focus ring. |

### Responsive and edge-state QA (real Chromium)

- **Sweep:** 20 primary routes (the 10 patient routes plus the results map view, 6 pharmacy and 3 institution screens) at 360, 390, 430, 768, 1024 and 1440 in EN (120 loads), and at 360, 768 and 1440 in BN (60 loads). Result: **0 horizontal overflows, 0 console errors, 0 hydration warnings**. `html[lang]` was `bn` on every BN load.
- **Real tiles (manual, one load per map screen):** results map 23/23 tiles HTTP 200, pharmacy details 6/6, blood match 15/15. Each showed `data-tiles="ok"` and a visible OSM credit.
- **Tile failure:** tiles return 500. The map reports `data-tiles="error"` with "Some map tiles didn’t load. The list still works." and Retry; pins, list and sheet keep working; no console errors.
- **Geolocation denied / offline:** covered by `map-engine.spec` (denied → demo location kept, with a message) and `patient-pharmacy-discovery.spec` (offline → list-only). The results map deliberately has no device-locate control; it uses the demo location or a manually chosen area.
- **Back/forward:** results list → map → pharmacy details. Back restores the map, back again the list, and forward the map. No errors.
- **Role switching:** pharmacy → institution → patient ×4, then results, blood match, POS, orders and requests, all with **motion on** (`no-preference`). 0 errors.
- **Rapid taps:** clicking POS "Complete sale" three times records exactly **1** sale. Double-submit guards for procurement (place and receive), institution verify and POS completion are covered by e2e.
- **Reset demo:** covered by `patient-donor-profile.spec` (7 assertions).
- **Lifecycle:** 6 SPA cycles of orders → results map → orders. Leaflet instances 1 → 0 each time; window/document listeners 151 ↔ 157 (no growth); live intervals constant at 3 (store ticker etc.).

### Accessibility

- `e2e/a11y.spec.ts`: axe-core 4 (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) on all 20 routes × desktop and mobile Chromium, plus a Bangla pass (home, POS) and a keyboard path on the results map (focus a pin, Enter selects it with `aria-pressed`, focus a cluster, then the zoom control with a visible focus ring). **0 serious or critical violations** remain, apart from the two documented below.
- Documented exceptions (label-in-name only): (1) the language switch shows "EN / বাং" but is named "Language: English. Switch to Bangla"; (2) the desktop avatar link shows initials but is named "Profile". The visible text is a code or initials, not a label; the names say what the controls do.
- Excluded from axe: Leaflet tile and shadow panes (decorative raster `img`s from a third party). Pins, clusters, controls and labels are our own elements and stay in scope.
- Keyboard: map pins and clusters are buttons and controls are reachable; focus handling in the mobile drawer, sheets and dialogs is asserted with `toBeFocused` in the shells, checkout, donor/profile and staff specs.

### Performance (measured)

Measured on this Mac (Apple silicon) with Chromium headless and the static export. The "4× CPU" rows use CDP CPU throttling.

| Measure | Result |
|---|---|
| Initial JS, `/patient/` | 10 files, **245 KB** transferred (890 KB decoded) |
| Initial JS, `/patient/results/` | 12 files, **254 KB** transferred (914 KB decoded) |
| Map code (Leaflet + supercluster chunk) | 168 KB raw / **49 KB gzip**. **Not** in the `/patient/` initial set and never fetched on home. On results it is fetched lazily after hydration. |
| Results map load (time to `data-map-ready`) | desktop 1.39 s / mobile 1.37 s; **CLS 0**; long tasks 0 (4× CPU: 1.65 s, 2–3 long tasks, max 104 ms, total ≤ 218 ms) |
| Map pan/zoom burst (6 drags + 4 wheel zooms) | **CLS 0, 0 long tasks** (also 0 at 4× CPU) |
| Blood matching while searching (load + widen to 10 km + 3 s) | **CLS 0**; 0 long tasks (4× CPU: load 2 tasks, max 63 ms; widen and search 0) |
| POS: add 20 items | 20 added in 1.34 s of scripted clicks, **CLS 0, 0 long tasks** (4× CPU: 1.74 s, 0 long tasks) |
| Home | CLS 0.002 |

### Before / after screenshots

The full sets are kept outside the repo: `scratchpad/shots/baseline-<route>-{390,1440}.png` (34) and `scratchpad/shots/after-<route>-{390,1440}.png` (38, which adds checkout and blood match). Curated WebP pairs (≈0.66 MB in total) are in [`docs/ux-upgrade/`](ux-upgrade/):

| Screen | Before | After |
|---|---|---|
| Home 1440 | [before](ux-upgrade/home-1440-before.webp) | [after](ux-upgrade/home-1440-after.webp) |
| Results 1440 (static image → live map split view) | [before](ux-upgrade/results-1440-before.webp) | [after](ux-upgrade/results-1440-after.webp) |
| Results map 360 (U8 inset fix) | — | [after](ux-upgrade/results-map-360-after.webp) |
| Pharmacy details 390 | [before](ux-upgrade/pharmacy-details-390-before.webp) | [after](ux-upgrade/pharmacy-details-390-after.webp) |
| Blood match 1440 (searching) | [before](ux-upgrade/blood-match-1440-before.webp) (pre-upgrade polish pass) | [after](ux-upgrade/blood-match-1440-after.webp) |
| POS 1440 | [before](ux-upgrade/pos-1440-before.webp) | [after](ux-upgrade/pos-1440-after.webp) |
| Orders 390 (empty state looks the same at rest; U6 changes are motion only) | [before](ux-upgrade/orders-390-before.webp) | [after](ux-upgrade/orders-390-after.webp) |

### Remaining limitations

- There is no You → pharmacy line or routing; distances are aerial.
- Public OSM tiles have no SLA. Real tiles were checked with one manual load per map screen, not in CI.
- Two documented label-in-name exceptions (language switch, avatar link).
- The performance numbers are from a fast desktop CPU (plus a 4× throttle), not a real low-end phone.

## Upgrade summary

- **Map library and provider:** Leaflet 1.9.4 (thin hook, no react-leaflet) + supercluster, on OpenStreetMap raster tiles (`tile.openstreetmap.org`, configurable via `NEXT_PUBLIC_MAP_TILE_URL` / `NEXT_PUBLIC_MAP_TILE_ATTRIBUTION`). Loaded lazily (49 KB gzip), never on home; tiles are never cached by the service worker.
- **Fixture counts:**

  | Entity | Count |
  |---|---|
  | Pharmacies | 30 |
  | Medicine variants | 26 |
  | Inventory batches | 371 |
  | Facilities | 7 |
  | Donors | 50 |
  | Donor area cells | 16 |

  All records are fictional, on real coordinates around Savar, JU, Dhamrai, Ashulia and Hemayetpur.
- **Changed routes:**
  - Live maps: `/patient/results/` (list + map, synced, snap sheet, search this area), `/patient/pharmacy/` (mini-map), `/patient/blood/match/` (facility map, radius, zones, demo controls).
  - Motion and interaction refinements on every patient, pharmacy and institution route.
- **PRs:** #23 U3 · #24 U2 · #25 U1 · #26 U5 · #27 U4 · #28 U6 · #29 U7 · #30 U8 (merge commits; branches and worktrees deleted after verification).

## Execution ledger

| Feature | Branch | Commits | PR | Validation | Merge | Cleanup |
|---|---|---|---|---|---|---|
| U3 · Expanded geographic demo data | `feature/expanded-geographic-demo-data` | 5 | #23 | lint · types · unit 183 · build · e2e 194 passed / 0 failed | 211e02c | branch + worktree deleted |
| U2 · Live OSM map engine | `feature/live-osm-map-engine` | 5 (+1 merge of main) | #24 | lint · types · unit 198 · build · e2e 214 passed / 0 failed (after merging main) | 7b22359 | branch + worktree deleted |
| U1 · UX audit and motion foundation | `feature/ux-audit-and-motion-foundation` | 7 (+1 merge of main) | #25 | lint · types · unit 211 · build · e2e 214 passed / 0 failed (after merging main) | 1c568a9 | branch + worktree deleted |
| U5 · Blood matching map UX | `feature/blood-matching-map-ux` | 4 + checklist | #26 | lint · types · unit 216 · build · e2e 222 passed / 0 failed | fb3a4ef | branch + worktree deleted |
| U4 · Pharmacy map discovery UX | `feature/pharmacy-map-discovery-ux` | 6 + 1 fix + checklist (+1 merge of main) | #27 | lint · types · build · e2e 230 passed / 0 failed; unit 26 files (Showcase timeout under load, passes alone) | 2683248 | branch + worktree deleted |
| U6 · Patient workflow motion | `feature/patient-workflow-motion` | 6 + checklist (+1 merge of main) | #28 | lint · types · unit 228 · build · e2e 242 passed / 0 failed | 97bad48 | branch + worktree deleted |
| U7 · Staff workflow UX | `feature/staff-workflow-ux` | 8 + checklist (+1 merge of main) | #29 | lint · types · unit 228 · build · e2e 253 passed / 0 failed | 89a3218 | branch + worktree deleted |
| U8 · Regression and final polish | `feature/ux-regression-and-final-polish` | 4 + ledger | #30 | lint · types · unit 228 · build · e2e 297 passed / 0 failed (incl. axe a11y) | see PR | branch + worktree deleted |
