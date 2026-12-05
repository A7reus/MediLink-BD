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

- [ ] Real-browser QA at 360/390/430/768/1024/1440, touch/drag where possible, before/after screenshots at 390×844 and 1440×1024
- [ ] Keyboard, focus, contrast, touch targets, EN/BN, reduced motion, back/forward, reset, rapid taps, repeated role switching, tile failure, permission denial
- [ ] Performance: bundle impact of map code (lazy), long tasks during map/animation, layout shift; observed numbers recorded
- [ ] Docs: README map/provider notes, limitations; final build + full test suite; deploy-ready

## Definition of done

- [ ] Every primary route and edge state audited; core workflows and branding preserved
- [ ] Every relevant map is a real interactive basemap; tiles load in a normal browser; pan/zoom work; attribution visible
- [ ] Expanded deterministic demo data, clearly fictional
- [ ] Map/list selection, clusters, search-this-area, filters, recenter and mobile sheet coherent; camera never fights the user
- [ ] Blood matching changes in place, respects verification and confirmation, handles no-match/withdrawal, coarse donor zones only
- [ ] Cross-portal state consistent across refresh, reset and rapid interactions
- [ ] Feedback immediate and purposeful; staff flows fast; reduced motion works
- [ ] Responsive screenshots, a11y checks, browser tests, lint/typecheck/unit/build pass (or limitations documented)
- [ ] All features merged via PRs and branches cleaned up
- [ ] Final report with before/after screenshots, provider choice, fixture counts, routes, scenarios, performance, PR links, limitations

## Execution ledger

| Feature | Branch | Commits | PR | Validation | Merge | Cleanup |
|---|---|---|---|---|---|---|
| U3 · Expanded geographic demo data | `feature/expanded-geographic-demo-data` | 5 | #23 | lint · types · unit 183 · build · e2e 194 passed / 0 failed | 211e02c | branch + worktree deleted |
| U2 · Live OSM map engine | `feature/live-osm-map-engine` | 5 (+1 merge of main) | #24 | lint · types · unit 198 · build · e2e 214 passed / 0 failed (after merging main) | 7b22359 | branch + worktree deleted |
| U1 · UX audit and motion foundation | `feature/ux-audit-and-motion-foundation` | 7 (+1 merge of main) | #25 | lint · types · unit 211 · build · e2e 214 passed / 0 failed (after merging main) | 1c568a9 | branch + worktree deleted |
| U5 · Blood matching map UX | `feature/blood-matching-map-ux` | 4 + checklist | #26 | lint · types · unit 216 · build · e2e 222 passed / 0 failed | fb3a4ef | branch + worktree deleted |
| U4 · Pharmacy map discovery UX | `feature/pharmacy-map-discovery-ux` | 6 + 1 fix + checklist (+1 merge of main) | #27 | lint · types · build · e2e 230 passed / 0 failed; unit 26 files (Showcase timeout under load, passes alone) | 2683248 | branch + worktree deleted |
| U6 · Patient workflow motion | `feature/patient-workflow-motion` | 6 + checklist (+1 merge of main) | #28 | lint · types · unit 228 · build · e2e 242 passed / 0 failed | 97bad48 | branch + worktree deleted |
| U7 · Staff workflow UX | `feature/staff-workflow-ux` | 8 + checklist (+1 merge of main) | #29 | lint · types · unit · build · full e2e (see PR) | see PR | branch + worktree deleted |
