# Frontend conventions (Figma → code)

How design-context output from the Figma MCP is turned into this codebase. Applies to every screen and component.

## Styling

- Tailwind CSS v4 with the Figma tokens as CSS custom properties (`src/app/globals.css`).
- Use tokens through the v4 variable shorthand: `bg-(--ml-bg-base)`, `text-(--ml-text-secondary)`, `border-(--ml-border-default)`, `rounded-(--ml-radius-lg)`, `p-(--ml-space-16)`, `gap-(--ml-space-12)`, `h-(--ml-control-height)`.
  Figma output such as `bg-[var(--ml-bg-base,white)]` becomes `bg-(--ml-bg-base)`; `text-[color:var(--ml-text-secondary,#51636b)]` becomes `text-(--ml-text-secondary)`.
- Raw values that are not tokens in Figma (e.g. `py-[14px]`, `gap-[10px]`, `size-[40px]`) stay as Tailwind arbitrary values with the exact Figma number.
- Typography uses the text-style utilities, never ad-hoc font sizes: `t-m-*` (Mobile), `t-d-*` (Desktop/web), `t-s-*` (Staff), `t-bn-*` (Bangla). Example: Figma `Mobile/Label` → `t-m-label`. Inter is the default family; `t-s-numeric*` switch to IBM Plex Mono; `t-bn-*` switch to Noto Sans Bengali.
- Elevation: `shadow-ml-1` (Raised), `shadow-ml-2` (Popover), `shadow-ml-3` (Sheet). Focus ring is global on `:focus-visible`.
- Staff portals set `data-density="compact"` on their shell; controls read `--ml-control-*`, `--ml-row-height`, `--ml-card-pad`.
- Breakpoints (from the Figma handoff board 43:14034): `sm` 600, `lg` 1024, `xl` 1280, `2xl` 1440.
  - Patient: `< 600` mobile composition with the fixed tab bar; `600–1023` tablet = mobile composition widened, top bar with menu button opening the navigation drawer (QA frame 34:3672), no tab bar; `≥ 1024` web composition with the web header, content max-width 1312 px.
  - Staff: `≥ 1280` full 232 px sidebar (Figma component 15:1582); `1024–1279` collapsed icon rail and secondary columns hidden (QA 33:2204, 33:2645); `< 1024` sidebar becomes an off-canvas drawer opened from the top bar.
- Do not add gradients, glass, extra shadows, radii or colours that are not in the Figma frame.

## Layout

- Convert Figma auto layout to flex/grid. Never absolutely position a whole page. Absolute positioning is fine for map pins/overlays, the fixed mobile tab bar, sticky action bars and decorative details.
- Remove Figma artefacts: `content-stretch`, `relative` everywhere, `shrink-0` where meaningless, `[word-break:break-word]`, `not-italic`, `font-['Inter:Medium']` (use the text utility), `data-node-id` (keep only where a test needs a hook; prefer `data-testid`).
- Respect fixed widths only where Figma has them (e.g. web side panels 360/400 px); otherwise use fluid widths so 360–430 px and 1024–1920 px reflow naturally.

## Assets

- Icons: `<Icon name="search" size={22} className="text-(--ml-icon-secondary)" />` from `@/components/icons/Icon`. The Figma `<img src={imgIconX}>` placeholders map to the icon whose `data-name` is `icon/x`. Colour comes from the surrounding token (`text-(--ml-icon-*)` or status fg). Never use another icon library.
- Brand: `<Brand variant="lockup" height={28} />`. Illustrations: `/illustrations/<name>.svg` at their reference width/height. Maps: live Leaflet/OpenStreetMap tiles in `GeoMap`; `/maps/osm-savar-dhamrai-muted.png` is the bundled fallback/snippet. Keep the visible `© OpenStreetMap contributors` credit.
- Never ship temporary Figma asset URLs.

## Components

- Primitives live in `src/components/ui/` and mirror Figma page 03 component sets: one component per set, variant axes as typed props (`variant`, `size`, `state`, `tone`…), interactive states via CSS (`hover:`, `focus-visible:`, `disabled:`, `aria-*`) rather than separate components.
- Use semantic elements: `<button>`, `<a>`/`<Link>`, `<label>`+`<input>`, `role="switch"` toggles, `<dialog>`-like modals with focus trap and Escape, tables with `<th scope>`.
- Touch targets ≥ 44 px on patient screens (Figma chips are 36 px tall with 44 px hit areas).
- Screens never import fixtures. They read the store via selectors and call domain actions.

## Text and i18n

- All user-facing strings go through `t("key")`: `const t = useT()` from `@/i18n` (client components). Copy must match Figma exactly in English. Bangla strings come from Figma frames 34:615 / 34:785 where available.
- Add keys to `src/i18n/en.ts` (flat, dot-namespaced per feature: `home.*`, `search.*`, `orders.*`…) and the same keys to `src/i18n/bn.ts` — `bn` is typed `Messages`, so a missing key fails `npm run typecheck`, and `i18n.test.tsx` rejects empty values or mismatched `{placeholders}`.
- Interpolation: `t("shell.demoChip", { role })`; numeric vars are rendered in the locale's digits. Use `formatNumber(n, locale)` / `localizeDigits(text, locale)` with `useLocale()` for numbers outside messages (Figma Bangla frames use Bangla digits). `useSetLocale()` changes and persists the locale. Outside React use `translate(locale, key)` from `@/i18n/core`.
- Before the store hydrates the locale is always `en`, so static HTML and first paint match.

## Shells and pages

- Portal layouts (`src/app/<portal>/layout.tsx`) render `PatientShell` / `StaffShell` from `src/components/shell/`. The shell owns `<main id="main">`, navigation, the demo role switcher, focus management and the route announcer; screens render only their content.
- Patient screens: wrap content in `PatientPage` (gutters 20/24 px, max 1312 px content) and start with `PatientPageHeader title={t("…")}` (the page `<h1>`; mobile app bar with optional `backHref` and the demo chip). Screens with a sticky bottom action bar call `useHideTabBar()`.
- Staff screens: the top bar renders the page `<h1>` from the route (`staff-nav.ts`), so screens start at `<h2>` inside `StaffPage` (24 px padding).
- Pages reading `?id=` must put the `useSearchParams` consumer inside `<Suspense>` (static export).
- Store-derived chrome (badges, counts) renders only after `useHydrated()` to avoid hydration mismatches.
- Money: BDT with `৳` prefix as in Figma (`৳80`, `৳1,240`). Quantities always carry their unit (`20 tablets`).
