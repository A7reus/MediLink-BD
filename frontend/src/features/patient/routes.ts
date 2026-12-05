/**
 * Stable patient URLs shared by U01 (home), U02 (search) and U03 (results).
 *
 * U02 → U03 contract: `/patient/results/?variant=<variantId>&qty=<n>&radius=<km>`
 *   - variant: MedicineVariant.id (e.g. "paracetamol-500")
 *   - qty: whole number ≥ 1, always in the variant's sale unit (tablets, sachets…), even when the
 *     patient counted in packs (2 strips of 10 → qty=20)
 *   - radius: one of RADIUS_STOPS (2 | 5 | 10 | 20) km
 *
 * U01 → U02: `/patient/medicines/?q=<text>[&variant=<id>][&qty=<n>][&radius=<km>]` — all optional;
 * `qty=0` (or any non-whole number) opens U02 in its invalid-quantity state (28:1386).
 *
 * U03 extra (all optional, shareable): `view=list|map` (mobile only; web is always split),
 * `sort=availability|distance|price`, `filter=<comma list of pickup,delivery,open,partial>`
 * ("partial" = Full quantity chip off), `selected=<pharmacyId>` (pin/card selection),
 * `demo=loading|error` (34:3362 / 34:3546). Without `variant` (U01 "View on map") U03 reopens the
 * last recent search on the map, or prompts for a medicine.
 *
 * U03 → U04: `/patient/pharmacy/?id=<pharmacyId>[&variant=<id>&qty=<n>][&fulfilment=pickup|courier]`.
 *
 * U04 → U05 (F06 checkout contract):
 *   `/patient/checkout/?pharmacy=<pharmacyId>&variant=<variantId>&qty=<n>&fulfilment=pickup|courier`
 *   - qty: whole number ≥ 1 in the variant's sale unit, ≤ the availability U04 showed
 *   - fulfilment: "courier" only when the pharmacy offers courier and the item is not cold-chain
 *   Checkout must re-check stock/price (`quote`, `createOrder`) — U04 only navigates, it holds nothing.
 *   `demo=stock-changed` opens the revalidation state (35:1276) without touching stock.
 *
 * U05 → U06: `/patient/orders/?id=<orderId>` (detail/tracking; unknown ids show "Order not found").
 *   Without `id` the list opens on the Active tab; `tab=active|completed|cancelled` picks a tab.
 */
import { RADIUS_STOPS, type RadiusKm } from "@/components/ui/RadiusSlider";

export const DEFAULT_RADIUS: RadiusKm = 5;
/** Variant returned by the simulated barcode scanner. */
export const DEMO_SCAN_VARIANT = "paracetamol-500";
/** U01 "In stock near …" shortcuts (Figma 18:271 / 19:312). */
export const HOME_SHORTCUTS = ["ors-sachet", "cetirizine-10", "amlodipine-5", "omeprazole-20"];

export function toRadius(raw: string | null | undefined): RadiusKm | null {
  const n = Number(raw);
  return (RADIUS_STOPS as readonly number[]).includes(n) ? (n as RadiusKm) : null;
}

export function searchHref(p: { q?: string; variant?: string; qty?: number | string; radius?: number } = {}) {
  const sp = new URLSearchParams();
  if (p.q) sp.set("q", p.q);
  if (p.variant) sp.set("variant", p.variant);
  if (p.qty !== undefined && p.qty !== "") sp.set("qty", String(p.qty));
  if (p.radius) sp.set("radius", String(p.radius));
  const qs = sp.toString();
  return `/patient/medicines/${qs ? `?${qs}` : ""}`;
}

export function resultsHref(p: { variant: string; qty: number; radius: number }) {
  const sp = new URLSearchParams({ variant: p.variant, qty: String(p.qty), radius: String(p.radius) });
  return `/patient/results/?${sp.toString()}`;
}

export type ResultsView = "list" | "map";
export type ResultsSort = "availability" | "distance" | "price";
export type ResultsFilter = "pickup" | "delivery" | "open" | "partial";
export const RESULTS_FILTERS: ResultsFilter[] = ["pickup", "delivery", "open", "partial"];
export const RESULTS_SORTS: ResultsSort[] = ["availability", "distance", "price"];

export interface ResultsParams {
  variant?: string;
  qty?: number;
  radius?: number;
  view?: ResultsView;
  sort?: ResultsSort;
  filters?: ResultsFilter[];
  selected?: string;
}

/** Full U03 URL incl. the optional view/sort/filter/selection state (defaults are omitted). */
export function resultsStateHref(p: ResultsParams) {
  const sp = new URLSearchParams();
  if (p.variant) sp.set("variant", p.variant);
  if (p.qty !== undefined) sp.set("qty", String(p.qty));
  if (p.radius) sp.set("radius", String(p.radius));
  if (p.view === "map") sp.set("view", "map");
  if (p.sort && p.sort !== "availability") sp.set("sort", p.sort);
  const filters = RESULTS_FILTERS.filter((f) => p.filters?.includes(f));
  if (filters.length) sp.set("filter", filters.join(","));
  if (p.selected) sp.set("selected", p.selected);
  const qs = sp.toString();
  return `/patient/results/${qs ? `?${qs}` : ""}`;
}

export function parseResultsParams(params: { get(name: string): string | null }) {
  const view: ResultsView = params.get("view") === "map" ? "map" : "list";
  const rawSort = params.get("sort") as ResultsSort | null;
  const sort: ResultsSort = rawSort && RESULTS_SORTS.includes(rawSort) ? rawSort : "availability";
  const filters = (params.get("filter") ?? "")
    .split(",")
    .filter((f): f is ResultsFilter => (RESULTS_FILTERS as string[]).includes(f));
  const rawQty = params.get("qty");
  const qty = rawQty && /^\d+$/.test(rawQty) && Number(rawQty) >= 1 ? Number(rawQty) : null;
  const demo = params.get("demo");
  return {
    variant: params.get("variant"),
    qty,
    radius: toRadius(params.get("radius")),
    view,
    sort,
    filters,
    selected: params.get("selected"),
    demo: demo === "loading" || demo === "error" ? demo : null,
  } as const;
}

export function pharmacyHref(
  id: string,
  p: { variant?: string; qty?: number; fulfilment?: "pickup" | "courier" } = {},
) {
  const sp = new URLSearchParams({ id });
  if (p.variant) sp.set("variant", p.variant);
  if (p.variant && p.qty !== undefined) sp.set("qty", String(p.qty));
  if (p.fulfilment) sp.set("fulfilment", p.fulfilment);
  return `/patient/pharmacy/?${sp.toString()}`;
}

export function checkoutHref(p: {
  pharmacy: string;
  variant: string;
  qty: number;
  fulfilment: "pickup" | "courier";
}) {
  const sp = new URLSearchParams({
    pharmacy: p.pharmacy,
    variant: p.variant,
    qty: String(p.qty),
    fulfilment: p.fulfilment,
  });
  return `/patient/checkout/?${sp.toString()}`;
}

/** U01 "View on map": U03 resolves it to the last search on the map (see ResultsScreen). */
export const MAP_HREF = "/patient/results/?view=map";
/** Radius used when U03 opens the map without a search (whole demo area, as in 20:609). */
export const MAP_RADIUS: RadiusKm = 20;

export type OrdersTab = "active" | "completed" | "cancelled";

export function ordersHref(p: { id?: string; tab?: OrdersTab } = {}) {
  const sp = new URLSearchParams();
  if (p.id) sp.set("id", p.id);
  if (p.tab && p.tab !== "active") sp.set("tab", p.tab);
  const qs = sp.toString();
  return `/patient/orders/${qs ? `?${qs}` : ""}`;
}
