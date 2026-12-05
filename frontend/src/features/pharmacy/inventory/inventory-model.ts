/**
 * P03 inventory view model — pure derivations from the shared demo state.
 * Per-batch rows: reserved units are attributed to sellable batches earliest-expiry first
 * (the same FEFO order `consumeFEFO` uses when an order completes), so the rows add up to
 * the variant's `stockLevel`.
 */
import { batchStatus, expiryEnd, isSellable, type StockStatus, stockLevel } from "@/domain/medicine/stock";
import type { DemoState, Id, InventoryBatch, MedicineVariant, Sale, StockAdjustment } from "@/domain/types";

export interface InventoryRow {
  batch: InventoryBatch;
  variant: MedicineVariant;
  onHand: number;
  reserved: number;
  available: number;
  status: StockStatus;
}

export function inventoryRows(state: DemoState, pharmacyId: Id, now: number): InventoryRow[] {
  const rows: InventoryRow[] = [];
  const byVariant = new Map<Id, InventoryBatch[]>();
  for (const b of state.batches) {
    if (b.pharmacyId !== pharmacyId) continue;
    byVariant.set(b.variantId, [...(byVariant.get(b.variantId) ?? []), b]);
  }
  for (const [variantId, batches] of byVariant) {
    const variant = state.variants.find((v) => v.id === variantId);
    if (!variant) continue;
    let reservedLeft = stockLevel(state, pharmacyId, variantId, now).reserved;
    const fefo = [...batches].sort(
      (a, b) => (expiryEnd(a.expiry) ?? Infinity) - (expiryEnd(b.expiry) ?? Infinity),
    );
    const share = new Map<Id, number>();
    for (const b of fefo) {
      if (!isSellable(b, now) || reservedLeft <= 0) continue;
      const take = Math.min(b.onHand, reservedLeft);
      share.set(b.id, take);
      reservedLeft -= take;
    }
    for (const b of batches) {
      const reserved = share.get(b.id) ?? 0;
      rows.push({
        batch: b,
        variant,
        onHand: b.onHand,
        reserved,
        available: isSellable(b, now) ? Math.max(0, b.onHand - reserved) : 0,
        status: batchStatus(state, b, now),
      });
    }
  }
  return rows;
}

export type StatusFilter = "all" | "low" | "near_expiry" | "expired" | "reserved" | "out" | "in_stock";
export type SortKey = "expiry" | "name" | "available" | "on_hand";

export interface InventoryQuery {
  q: string;
  status: StatusFilter;
  category: string; // "all" or a category name
  sort: SortKey;
}

export function filterRows(rows: InventoryRow[], query: InventoryQuery): InventoryRow[] {
  const q = query.q.trim().toLowerCase();
  const out = rows.filter((r) => {
    if (q) {
      const hay = `${r.variant.name} ${r.variant.generic} ${r.batch.batchNo} ${r.variant.aliases.join(" ")}`;
      if (!hay.toLowerCase().includes(q)) return false;
    }
    if (query.category !== "all" && r.variant.category !== query.category) return false;
    switch (query.status) {
      case "all":
        return true;
      case "reserved":
        return r.reserved > 0;
      default:
        return r.status === query.status;
    }
  });
  const cmp: Record<SortKey, (a: InventoryRow, b: InventoryRow) => number> = {
    expiry: (a, b) => (expiryEnd(a.batch.expiry) ?? Infinity) - (expiryEnd(b.batch.expiry) ?? Infinity),
    name: (a, b) => a.variant.name.localeCompare(b.variant.name),
    available: (a, b) => a.available - b.available,
    on_hand: (a, b) => b.onHand - a.onHand,
  };
  // "expiry" keeps the seed (catalogue) order so the Figma default reads top-down as listed;
  // explicit sorts are stable.
  if (query.sort === "expiry") return out;
  return [...out].sort(cmp[query.sort]);
}

/**
 * Summary chips. The demo models 11 batches of the 214 listings Figma shows; the other
 * listings are simulated aggregates (fixed offsets) so the chips read like the frame while
 * every modelled change (a sale, an adjustment) still moves them live.
 */
export const UNMODELLED = { in_stock: 190, low: 6, near_expiry: 3, expired: 0, out: 10 } as const;

export function summaryCounts(rows: InventoryRow[], listings: number) {
  const n = (s: StockStatus) => rows.filter((r) => r.status === s).length + UNMODELLED[s];
  return {
    products: listings,
    in_stock: n("in_stock"),
    low: n("low"),
    near_expiry: n("near_expiry"),
    expired: n("expired"),
    out: n("out"),
  };
}

/** The latest counter sale at the pharmacy, if it happened within `windowMs` (after-sale banner). */
export function recentSale(
  state: DemoState,
  pharmacyId: Id,
  now: number,
  windowMs = 15 * 60_000,
): Sale | null {
  const sale = state.sales.find((s) => s.pharmacyId === pharmacyId);
  return sale && now - sale.at <= windowMs ? sale : null;
}

export interface HistoryEntry {
  id: string;
  at: number;
  kind: "reserve" | "adjust";
  title: string;
  /** Source key for the subtitle ("manual" | "pos" | "order" | "procurement" | "system"). */
  source: StockAdjustment["source"] | "system";
  delta: number;
  orderId?: string;
}

/** Stock history for one batch: its adjustments plus the holds placed on it (latest first). */
export function batchHistory(state: DemoState, now: number, batchId: Id): HistoryEntry[] {
  const batch = state.batches.find((b) => b.id === batchId);
  if (!batch) return [];
  const rows = inventoryRows(state, batch.pharmacyId, now);
  const fefoBatch = rows
    .filter((r) => r.batch.variantId === batch.variantId && isSellable(r.batch, now))
    .sort((a, b) => (expiryEnd(a.batch.expiry) ?? Infinity) - (expiryEnd(b.batch.expiry) ?? Infinity))[0];
  const entries: HistoryEntry[] = state.adjustments
    .filter((a) => a.batchId === batchId)
    .map((a) => ({
      id: a.id,
      at: a.at,
      kind: "adjust" as const,
      title: a.reason,
      source: a.source,
      delta: a.delta,
    }));
  if (fefoBatch?.batch.id === batchId) {
    for (const r of state.reservations) {
      if (r.pharmacyId !== batch.pharmacyId || r.variantId !== batch.variantId || r.status !== "active")
        continue;
      entries.push({
        id: r.id,
        at: r.createdAt,
        kind: "reserve",
        title: r.orderId,
        source: "system",
        delta: r.qty,
        orderId: r.orderId,
      });
    }
  }
  return entries.sort((a, b) => b.at - a.at);
}

/** Active holds on a variant at a pharmacy (order ids), for the drawer and banner copy. */
export function activeHolds(state: DemoState, pharmacyId: Id, variantId: Id) {
  return state.reservations.filter(
    (r) => r.status === "active" && r.pharmacyId === pharmacyId && r.variantId === variantId,
  );
}
