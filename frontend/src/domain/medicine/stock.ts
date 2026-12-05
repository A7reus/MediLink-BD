import type { DemoState, Id, InventoryBatch, Timestamp } from "../types";

const DAY = 86_400_000;

/** Last instant of the expiry month ("2027-08" → 31 Aug 2027 23:59:59.999 UTC). */
export function expiryEnd(expiry: string | null): Timestamp | null {
  if (!expiry) return null;
  const [y, m] = expiry.split("-").map(Number);
  return Date.UTC(y, m, 1) - 1; // month is 1-based → Date.UTC(y, m) is the 1st of next month
}

export const isExpired = (b: InventoryBatch, now: number) => {
  const end = expiryEnd(b.expiry);
  return end !== null && end < now;
};

export function daysToExpiry(b: InventoryBatch, now: number): number | null {
  const end = expiryEnd(b.expiry);
  return end === null ? null : Math.floor((end - now) / DAY);
}

export const NEAR_EXPIRY_DAYS = 90;

/** Sellable = listed, not expired. Expired stock is never offered to patients or POS. */
export const isSellable = (b: InventoryBatch, now: number) => b.listed && !isExpired(b, now);

export function batchesFor(state: DemoState, pharmacyId: Id, variantId: Id): InventoryBatch[] {
  return state.batches.filter((b) => b.pharmacyId === pharmacyId && b.variantId === variantId);
}

export function reservedQty(state: DemoState, pharmacyId: Id, variantId: Id): number {
  let n = 0;
  for (const r of state.reservations)
    if (r.status === "active" && r.pharmacyId === pharmacyId && r.variantId === variantId) n += r.qty;
  return n;
}

export interface StockLevel {
  onHand: number;
  sellableOnHand: number;
  reserved: number;
  /** max(0, sellableOnHand − reserved) — the only number patients and POS may use. */
  available: number;
  price: number | null;
  nearestExpiry: InventoryBatch | null;
  updatedAt: number;
}

export function stockLevel(state: DemoState, pharmacyId: Id, variantId: Id, now: number): StockLevel {
  const batches = batchesFor(state, pharmacyId, variantId);
  let onHand = 0;
  let sellable = 0;
  let price: number | null = null;
  let nearest: InventoryBatch | null = null;
  let updatedAt = 0;
  for (const b of batches) {
    onHand += b.onHand;
    updatedAt = Math.max(updatedAt, b.updatedAt);
    if (isSellable(b, now)) {
      sellable += b.onHand;
      if (b.onHand > 0) {
        price = price ?? b.price;
        if (!nearest || (expiryEnd(b.expiry) ?? Infinity) < (expiryEnd(nearest.expiry) ?? Infinity))
          nearest = b;
      }
    }
  }
  if (price === null) price = batches[0]?.price ?? null;
  const reserved = reservedQty(state, pharmacyId, variantId);
  return {
    onHand,
    sellableOnHand: sellable,
    reserved,
    available: Math.max(0, sellable - reserved),
    price,
    nearestExpiry: nearest,
    updatedAt,
  };
}

/**
 * Remove `qty` units from sellable batches, earliest expiry first (FEFO).
 * Returns updated batches and the batch numbers used, or null if not enough sellable stock.
 */
export function consumeFEFO(
  batches: InventoryBatch[],
  pharmacyId: Id,
  variantId: Id,
  qty: number,
  now: number,
): { batches: InventoryBatch[]; used: { batchId: Id; batchNo: string; qty: number }[] } | null {
  const pool = batches
    .filter(
      (b) => b.pharmacyId === pharmacyId && b.variantId === variantId && isSellable(b, now) && b.onHand > 0,
    )
    .sort((a, b) => (expiryEnd(a.expiry) ?? Infinity) - (expiryEnd(b.expiry) ?? Infinity));
  const total = pool.reduce((s, b) => s + b.onHand, 0);
  if (total < qty) return null;
  let left = qty;
  const take = new Map<Id, number>();
  for (const b of pool) {
    if (left === 0) break;
    const t = Math.min(b.onHand, left);
    take.set(b.id, t);
    left -= t;
  }
  const used: { batchId: Id; batchNo: string; qty: number }[] = [];
  const next = batches.map((b) => {
    const t = take.get(b.id);
    if (!t) return b;
    used.push({ batchId: b.id, batchNo: b.batchNo, qty: t });
    return { ...b, onHand: b.onHand - t, updatedAt: now };
  });
  return { batches: next, used };
}

export type StockStatus = "in_stock" | "low" | "out" | "near_expiry" | "expired";

/** Row status as shown in P03 (per batch). */
export function batchStatus(state: DemoState, b: InventoryBatch, now: number): StockStatus {
  if (isExpired(b, now)) return "expired";
  if (b.onHand === 0) return "out";
  const d = daysToExpiry(b, now);
  if (d !== null && d <= NEAR_EXPIRY_DAYS) return "near_expiry";
  const level = stockLevel(state, b.pharmacyId, b.variantId, now);
  if (level.available < b.reorderLevel) return "low";
  return "in_stock";
}
