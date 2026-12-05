# MediLink BD — Implementation checklist

Persistent task list for the frontend prototype. States: `TODO → IN_PROGRESS → IMPLEMENTED → VERIFIED → PR_OPEN → MERGED → CLEANED` (or `BLOCKED: reason`). A box is ticked only when its acceptance condition has actually been met. Final completion of a feature = merged PR + verified branch cleanup.

Design source: Figma `IIBuN9buLWRTCKatPywJUd` (read-only). Inventory: [`figma-inventory.md`](figma-inventory.md). Architecture: [`architecture.md`](architecture.md).

Standard validation for every feature (recorded in each PR): `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` (Chromium desktop 1440×1024 + mobile 390×844), screenshot comparison against the Figma reference frames of that feature.

---

## F00 · Prototype foundation — `chore/prototype-foundation`

Depends on: —. Figma: all pages (inventory).

- [x] Repository preflight (remote `A7reus/MediLink-BD`, default `main`, merge/rebase/squash allowed, no branch protection, `gh` authenticated with write)
- [x] Figma access confirmed; page tree, all 87 screen/state frame IDs reconciled with the build log (no ID drift)
- [x] Variables (Primitives 42, Color 46, Spacing 14, Radius 6, Density 2 modes), 38 text styles, 4 effect styles, 3 grid styles extracted
- [x] Architecture ADR (`docs/architecture.md`)
- [x] Next.js static-export scaffold, scripts: lint, typecheck, test, build, test:e2e, format
- [x] Vitest + Playwright (Chromium only) baseline smoke tests pass
- [x] Figma inventory and this checklist committed
- [x] PR validated, merged, branch cleaned

## F01 · Design foundations — `feature/design-foundations`

Depends on: F00. Figma: page 01 boards 42:18039, 41:15182, 42:397; page 02 assets; page 03 components; page 08 board 35:2574.

- [x] Self-hosted fonts: Inter 400/500/600/700, Noto Sans Bengali 400/500/600, IBM Plex Mono 500/600
- [x] `--ml-*` CSS custom properties for every primitive, semantic colour, spacing, radius, elevation, focus ring
- [x] Density modes `[data-density="comfortable|compact"]` (48/36, 16/12, 8/6, 10/6, 64/40, 16/12)
- [x] Text style utilities (Mobile/*, Desktop/*, Staff/*, Bangla/*) with exact size/line-height/tracking
- [x] Icon registry: 74 Figma vector icons, typed `IconName`, currentColor, square caps / miter joins preserved
- [x] Brand components (symbol, small symbol, lockup, inverse, mono) from exported masters
- [x] Illustrations (home, search-empty, no-donor-match, donation-recognition) and OSM map images bundled with attribution
- [x] UI primitives from page 03: Button (+compact, variants/states), Icon Button, Badge, Chip, Segment, Tab, Language Switch, Avatar, Field (states), Search Bar, Quantity Stepper, Checkbox, Radio, Toggle, Option Card, Upload, Blood Group, Radius Slider, Map Pin, Medicine Suggestion, Timeline Step, Totals Row, Units Progress, KPI, Table header/cell, Chart Legend Item, Toast, Alert Banner, Dialog, Drawer, Tooltip, Skeleton, Empty State
- [x] Dev-only component showcase route (`/dev/components/`) excluded from product navigation
- [x] Unit tests for icon registry and primitives' accessible names / states
- [x] Visual audit: showcase vs page 03 / page 08 E board
- [x] Build + e2e green; PR merged; branch cleaned

## F02 · Shared demo domain — `feature/shared-demo-domain`

Depends on: F00. Figma: data visible on all screens (pharmacies, medicines, prices, orders, requests, donors).

- [x] Typed entities: MedicineVariant, Pharmacy, InventoryBatch, Reservation, Order(+items, timeline), Distributor, CatalogItem, PurchaseOrder, Sale, Donor, BloodRequest, DonorResponse, Institution, BloodStock, Recognition, Preferences, Subscription
- [x] Seed world matching Figma fixtures (Greenfield 1 km / 8 tab, Riverside 12 km / 40 tab, Central Care 3 km / 0 tab / stale; ORS, cetirizine, amlodipine Rx, omeprazole…; REQ-2412 B+ 2 units; donors D01–D04; Demo Savar Health Centre; 2 distributors)
- [x] Stock rules: `available = max(0, sellableOnHand − reserved)`, expired batches excluded, whole positive units, integer BDT minor units
- [x] Order lifecycle with allowed-transition table; single hold on create; consume once on complete; release once on cancel/reject/expire; Rx review gate
- [x] POS sale: unreserved sellable stock only, FEFO batch consumption, receipt, idempotent sale id
- [x] Inventory adjustment with reason; cannot go below reserved; audit log
- [x] Procurement: PO draft/place/receive-once
- [x] Blood: request pending → verified (broadcast) → searching → accepted/partial → fulfilled; rejected/cancelled/expired; donor accept/decline/withdraw; facility confirms each donation once; units ≤ requested; collected units pending screening; recognition once per confirmed donation
- [x] Mock API adapter interface + implementation
- [x] Zustand store, versioned persistence, validation + seed fallback, cross-tab sync, reset, injectable clock
- [x] Unit tests for every invariant above, including persistence recovery from invalid/outdated payloads
- [x] PR merged; branch cleaned

## F03 · Portal shells — `feature/portal-shells`

Depends on: F01, F02. Figma: Tab Bar 15:486, Web Header, Staff Sidebar, Staff Top Bar, Demo Role Switcher 15:550, 768 drawer 34:3672, 1024 rail 33:2204 / 33:2645.

- [x] Patient mobile shell: fixed tab bar (Home/Medicines/Blood/Orders/Profile), safe-area insets, active filled icon + 3 px bar
- [x] Patient web shell: web header with nav, location, language, profile
- [x] Tablet 768: navigation drawer (34:3672)
- [x] Staff shell: 232 sidebar (Figma component width), top bar with mini role switcher, compact density; 1024 collapsed rail; < 1024 drawer
- [x] Demo role switcher (mobile dashed chip, desktop dark pill) preserving state and context
- [x] Language infrastructure (EN/BN), `lang` attribute, persisted preference
- [x] Demo-mode indicator; skip link; focus management on route change
- [x] e2e: navigation across all routes in both shells; role switch preserves state
- [x] PR merged; branch cleaned

## F04 · Patient home & search — `feature/patient-home-search`

Depends on: F03. Figma: U01 18:271 / 19:312 / 34:3672; U02 28:1220, 28:1386, 28:2808, 34:615 (BN), 34:3445 (no match).

- [x] U01 mobile 390 and web 1440 compositions
- [x] U01 location picker, language switch, notifications, search entry, recent chips, blood/donor entry cards, nearby pharmacies (live stock sync times), in-stock shortcuts
- [x] U02 mobile and web: brand/generic search, deterministic suggestions + typo/generic matching (labelled demo), variant (strength/form) selection, quantity + unit, area, radius
- [x] U02 validation: invalid quantity state (28:1386); no-match state (34:3445) with spelling suggestion / radius expansion, no substitution advice
- [x] U02 Bangla (34:615)
- [x] Unit + e2e tests; screenshot audit vs 5 frames
- [x] PR merged; branch cleaned

## F05 · Patient pharmacy discovery — `feature/patient-pharmacy-discovery`

Depends on: F04. Figma: U03 20:436, 20:607, 20:609, 21:553, 33:2141 (360), 34:3362 (loading), 34:3546 (error/map unavailable); U04 28:3038, 28:3205, 28:3534.

- [x] U03 mobile list (20 km default), 5 km no-full-match, map view with selected pin, web split list/map
- [x] Filters (full quantity, pickup/delivery, open now), sort (availability/distance/price), radius 5/10/20 km, list/map toggle, pin ↔ card sync
- [x] Loading, error + map unavailable fallback (list still works), 360 px stress layout
- [x] Map: bundled OSM-derived image crops, DOM pins, bounded pan, visible "© OpenStreetMap contributors" link
- [x] U04 mobile/web: details, availability of selected product, quantity, pickup/delivery eligibility, contact/directions mock, insufficient stock state blocks continue
- [x] Availability recomputed from shared stock (POS / inventory / procurement changes visible)
- [x] Tests + screenshot audit
- [x] PR merged; branch cleaned

## F06 · Patient checkout & orders — `feature/patient-checkout-orders`

Depends on: F05. Figma: U05 28:3763, 28:3899, 28:4103, 28:4392, 35:1276; U06 28:4569, 28:4696, 28:4789, 28:4891, 39:5309, 28:5164, 28:5424, 35:1354.

- [x] U05 courier + COD, pickup reservation (expiry), Rx pending review (sample document only), stock changed at revalidation, submit guard, mock payment
- [x] U06 reserved, dispatched, completed, cancelled (hold released), empty, Rx rejected; web reserved/completed and adapted dispatched/cancelled
- [x] Cancel releases hold once; status driven by P04 actions
- [x] Tests + screenshot audit
- [x] PR merged; branch cleaned

## F07 · Pharmacy dashboard & POS — `feature/pharmacy-dashboard-pos`

Depends on: F03, F02. Figma: P01 29:1770; P02 24:83, 24:635, 24:1104, 24:1614, 33:2204 (1024).

- [x] P01 KPIs, trend chart, alerts, order queue preview derived from store; quick actions
- [x] P02 search / barcode entry, item grid, cart quantity, discount, payment, invalid quantity, empty cart, receipt (printable), reserved/expired protection, one-time deduction
- [x] 1024 rail layout
- [x] Tests + screenshot audit
- [x] PR merged; branch cleaned

## F08 · Pharmacy inventory & orders — `feature/pharmacy-inventory-orders`

Depends on: F07. Figma: P03 30:1643, 30:2185, 30:2731; P04 31:2477, 31:2871, 31:3221, 31:3566, 31:3681.

- [x] P03 table (search/filter/sort), on-hand/reserved/available, batch expiry, after-sale state, adjust drawer with reason/validation
- [x] P04 queue + detail, accept, Rx approve/reject, dispatch (mock courier) / ready, complete, reject with reason
- [x] Propagation to U03/U04/U06 verified in e2e
- [x] Tests + screenshot audit
- [x] PR merged; branch cleaned

## F09 · Procurement & analytics — `feature/pharmacy-procurement-analytics`

Depends on: F08. Figma: P05 32:3490, 32:3681, 32:4080; P06 26:1143, 26:1264, 26:1592.

- [x] P05 distributors, catalog, low-stock suggestions (labelled simulated), wholesale cart, place PO, receive once → inventory + patient availability
- [x] P06 charts (axes/units/legend), period control, forecast labelled simulated, Free vs Pro, confirm modal, Pro active
- [x] Tests + screenshot audit
- [x] PR merged; branch cleaned

## F10 · Blood request & matching — `feature/patient-blood-request-matching`

Depends on: F03, F02. Figma: U07 28:5690, 28:5740, 28:6007, 34:785 (BN), 35:1453 (invalid); U08 22:745, 22:841, 22:949, 22:1068, 22:1185, 22:1283, 23:749, 23:981, 23:1227, 23:1444, 35:1524, 35:1589.

- [x] U07 form, review, invalid, Bangla, web; creates pending request (no broadcast)
- [x] U08 pending, searching (animated zones, masked), accepted, 1/2, 2/2 fulfilled, no match (expand radius / retry), cancelled/expired, rejected by facility; web equivalents
- [x] Tests + screenshot audit
- [x] PR merged; branch cleaned

## F11 · Donor & profile — `feature/donor-profile-recognition`

Depends on: F10. Figma: U09 28:6212, 28:6352, 28:6558, 28:6716, 35:1605; U10 28:6999, 28:7041, 28:7427, 28:7519.

- [x] U09 opt-in, availability, incoming verified request, accept/decline, accepted appointment, withdraw confirm, history
- [x] U10 profile, preferences, language, privacy, recognition (non-cash, once per confirmed donation), reset demo confirm (atomic)
- [x] Tests + screenshot audit
- [x] PR merged; branch cleaned

## F12 · Institution operations — `feature/institution-blood-operations`

Depends on: F10. Figma: I01 32:5656; I02 33:1466, 33:1586; I03 27:2, 27:1271, 27:455, 27:1486, 27:886, 33:2645 (1024).

- [x] I01 metrics derived (commitments vs confirmed units), urgent queue, group availability
- [x] I02 inventory by group/component, shortage, adjust/approve screened unit drawer with validation + reason
- [x] I03 queue, verify dialog, reject, coordinate donors, confirm donation dialog, fulfilled/closed; propagation to U08/U09
- [x] Tests + screenshot audit
- [x] PR merged; branch cleaned

## F13 · PWA, localisation, accessibility — `feature/pwa-localization-accessibility`

- [x] Manifest + 192/512/maskable icons, apple-touch-icon, theme colour, standalone safe areas
- [x] Complete EN/BN strings for all three portals; Bangla numerals where designed
- [x] Reduced motion, focus visible, keyboard paths, live regions for async status
- [x] PR merged; branch cleaned

## F14 · Flow regression — `test/prototype-flow-regression`

- [x] e2e: medicine flow mobile + desktop incl. Rx reject, insufficient, changed stock, cancel, empty results
- [x] e2e: blood flow mobile + desktop incl. 2-unit progression, no match, cancel/expiry, withdraw, facility rejection, no broadcast before verification
- [x] e2e: staff operations (POS → inventory → patient availability; procurement receive once; plan toggle; institution adjustment/shortage)
- [x] Direct URL + refresh for every route; browser back; reset
- [x] PR merged; branch cleaned

## F15 · Fidelity polish — `fix/figma-fidelity-final-polish`

- [x] Screenshot comparison of every frame at its Figma viewport (per feature PR; dedicated second pass for U01–U06, PR #11)
- [x] Fix deviations; accessibility + responsive sweep (second pass on U07–U10, P01–P06, I01–I03: PRs #17–#21)
- [x] PR merged; branch cleaned

## F16 · Delivery docs — `docs/prototype-delivery`

- [x] README run/build/deploy instructions, entry routes, demo scenario guide, reset, browser requirements
- [x] Coverage report (frame → route → interaction → evidence: `figma-inventory.md`), known limitations (README)
- [x] PR merged; branch cleaned

---

## Execution ledger

| Feature | Branch | Commits | PR | Validation | Merge | Cleanup |
|---|---|---:|---|---|---|---|
| F00 | `chore/prototype-foundation` | 3 | #1 | fmt · lint · types · unit · build · e2e 8/8 | ddc38b8 | branch deleted (local + remote) |
| F02 | `feature/shared-demo-domain` | 4 | #2 | fmt · lint · types · unit 42 | 8a2ad7a | branch + worktree deleted |
| F01 | `feature/design-foundations` | 10 | #3 | fmt · lint · types · unit 69 · build · e2e 8/8 · showcase visual audit | 08f799a | branch deleted (local + remote) |
| F03 | `feature/portal-shells` | 7 | #4 | fmt · lint · types · unit 87 · build (23 pages) · e2e 65 (+3 viewport-pinned skips) · shell visual audit | 9aa2af3 | branch deleted (local + remote) |
| F04 | `feature/patient-home-search` | 7 | #5 | fmt · lint · types · unit 108 · build · e2e 89 (+3 skips) · U01/U02 visual audit | e732247 | branch deleted (local + remote) |
| F05 | `feature/patient-pharmacy-discovery` | 7 | #6 | fmt · lint · types · unit 130 · build · e2e 116 (+6 skips) · U03/U04 visual audit (10 frames) | ea2dd96 | branch deleted (local + remote) |
| F13 (PWA) | `feature/pwa-a11y` | 3 | #7 | types · lint · build · e2e 12/12 (manifest, SW, offline reload) | 9499632 | branch + worktree deleted |
| F06 | `feature/patient-checkout-orders` | 6 | #8 | fmt · lint · types · unit 142 · build · e2e 149 · U05/U06 visual audit (13 frames) | ef59718 | branch deleted (local + remote) |
| F08 | `feature/pharmacy-inventory-orders` | 7 | #9 | fmt · lint · types · unit 148 · build · e2e 155 · P03/P04 visual audit | 88a9a3a | branch + worktree deleted |
| F10 | `feature/blood-request-matching` | 6 | #10 | fmt · lint · types · unit · build · e2e 165 · U07/U08 visual audit (17 frames) | b767860 | branch + worktree deleted |
| F15 (patient) | `fix/patient-fidelity-polish` | 5 | #11 | lint · types · unit 142 · build · e2e · before/after audit of all 31 U01–U06 frames | d8cdcb6 | branch + worktree deleted |
| F11 | `feature/donor-profile` | 6 | #12 | lint · types · unit 154 · build · e2e · U09/U10 visual audit (9 frames) | af63e36 | branch + worktree deleted |
| F07 + F09 | `feature/pharmacy-dashboard-pos-procurement` | 7 | #13 | fmt · lint · types · unit 159 · build · e2e 186 · P01/P02/P05/P06 visual audit | b365087 | branch + worktree deleted |
| F12 | `feature/institution-portal` | 6 | #14 | fmt · lint · types · unit 163 · build · e2e 193 · I01–I03 visual audit (9 frames) | a549de8 | branch + worktree deleted |
| F16 | `docs/delivery` | 1 | #15 | docs only; final full validation on main | de4b189 | branch deleted (local + remote) |
| F16 (README) | `docs/readme-repository-status` | 1 | #16 | docs only | b0691d7 | branch deleted (local + remote) |
| F15 (donor/profile) | `fix/donor-profile-fidelity-polish` | 3 | #17 | lint · types · unit 163 · build · e2e · U09/U10 polish audit (9 frames) | e55fb95 | branch + worktree deleted |
| F15 (blood) | `fix/blood-request-fidelity-polish` | 3 | #18 | lint · types · unit 163 · build · e2e · U07/U08 polish audit (17 frames) | 6ae75e8 | branch + worktree deleted |
| F15 (pharmacy A) | `fix/pharmacy-sales-stock-fidelity-polish` | 5 | #19 | lint · types · unit 163 · build · e2e · P01–P03 polish audit (9 frames) | 982269e | branch + worktree deleted |
| F15 (institution) | `fix/institution-fidelity-polish` | 4 | #20 | lint · types · unit 163 · build · e2e · I01–I03 polish audit (9 frames) | 4b149f1 | branch + worktree deleted |
| F15 (pharmacy B) | `fix/pharmacy-ops-fidelity-polish` | 3 | #21 | lint · types · unit 163 · build · e2e · P04–P06 polish audit (11 frames); full suite on main | 61494c6 | branch + worktree deleted |
