/**
 * Read models for the pharmacy portal (P01 dashboard, P02 POS, P05 procurement, P06 analytics).
 * Live numbers come from the shared demo state (batches, reservations, sales, orders); history
 * that the demo does not model (previous days, other SKUs) comes from deterministic seeded
 * series and is always labelled as seeded/simulated in the UI.
 */
import type { DemoState, Id, InventoryBatch, MedicineVariant, Order } from "../types";
import { isActive } from "./orders";
import { daysToExpiry, isExpired, NEAR_EXPIRY_DAYS, stockLevel, type StockLevel } from "./stock";

const DAY = 86_400_000;

export interface StockRow {
  variant: MedicineVariant;
  level: StockLevel;
  /** Batch shown in the row: earliest-expiry sellable batch with stock, else the first batch. */
  batch: InventoryBatch | null;
  reorderLevel: number;
  low: boolean;
  out: boolean;
  /** Days to expiry of the shown batch when within the near-expiry window. */
  expiresInDays: number | null;
}

/** One row per variant stocked by the pharmacy, in seed order. */
export function stockRows(state: DemoState, pharmacyId: Id, now: number): StockRow[] {
  const seen = new Set<Id>();
  const rows: StockRow[] = [];
  for (const b of state.batches) {
    if (b.pharmacyId !== pharmacyId || seen.has(b.variantId)) continue;
    seen.add(b.variantId);
    const variant = state.variants.find((v) => v.id === b.variantId);
    if (!variant) continue;
    const level = stockLevel(state, pharmacyId, b.variantId, now);
    const all = state.batches.filter((x) => x.pharmacyId === pharmacyId && x.variantId === b.variantId);
    const batch = level.nearestExpiry ?? all.find((x) => !isExpired(x, now)) ?? all[0] ?? null;
    const reorderLevel = Math.max(...all.map((x) => x.reorderLevel));
    const d = level.nearestExpiry ? daysToExpiry(level.nearestExpiry, now) : null;
    rows.push({
      variant,
      level,
      batch,
      reorderLevel,
      out: level.available === 0,
      low: level.available > 0 && level.available <= reorderLevel,
      expiresInDays: d !== null && d <= NEAR_EXPIRY_DAYS ? d : null,
    });
  }
  return rows;
}

export type AttentionIssue =
  | { kind: "low"; reserved: number }
  | { kind: "below_reorder"; reorderLevel: number }
  | { kind: "out" }
  | { kind: "near_expiry"; days: number; cold: boolean }
  | { kind: "expired" };

export interface AttentionRow {
  key: string;
  variant: MedicineVariant;
  batchNo: string;
  available: number;
  issue: AttentionIssue;
  action: "reorder" | "review";
}

/** P01 "Needs attention": low / out of stock SKUs and near-expiry or expired batches with stock. */
export function attentionRows(state: DemoState, pharmacyId: Id, now: number): AttentionRow[] {
  const rows: AttentionRow[] = [];
  const stock = stockRows(state, pharmacyId, now);
  for (const r of stock) {
    if (r.low)
      rows.push({
        key: `${r.variant.id}:low`,
        variant: r.variant,
        batchNo: r.batch?.batchNo ?? "—",
        available: r.level.available,
        issue:
          r.level.reserved > 0
            ? { kind: "low", reserved: r.level.reserved }
            : { kind: "below_reorder", reorderLevel: r.reorderLevel },
        action: "reorder",
      });
  }
  for (const r of stock) {
    if (r.expiresInDays !== null && r.level.nearestExpiry)
      rows.push({
        key: `${r.variant.id}:exp`,
        variant: r.variant,
        batchNo: r.level.nearestExpiry.batchNo,
        available: r.level.available,
        issue: { kind: "near_expiry", days: r.expiresInDays, cold: r.variant.coldChain },
        action: "review",
      });
  }
  for (const b of state.batches) {
    if (b.pharmacyId !== pharmacyId || !isExpired(b, now) || b.onHand === 0) continue;
    const variant = state.variants.find((v) => v.id === b.variantId);
    if (variant)
      rows.push({
        key: `${b.id}:expired`,
        variant,
        batchNo: b.batchNo,
        available: 0,
        issue: { kind: "expired" },
        action: "review",
      });
  }
  for (const r of stock) {
    if (r.out)
      rows.push({
        key: `${r.variant.id}:out`,
        variant: r.variant,
        batchNo: r.batch && r.batch.onHand > 0 ? r.batch.batchNo : "—",
        available: 0,
        issue: { kind: "out" },
        action: "reorder",
      });
  }
  return rows;
}

export const startOfDay = (now: number) => {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Today's sales: seeded baseline (other SKUs, earlier today) + live counter sales. */
export function salesToday(state: DemoState, pharmacyId: Id, now: number) {
  const from = startOfDay(now);
  const live = state.sales.filter((s) => s.pharmacyId === pharmacyId && s.at >= from);
  const base = state.account.pharmacyId === pharmacyId ? state.account.baseline : null;
  return {
    count: (base?.salesTodayCount ?? 0) + live.length,
    total: (base?.salesToday ?? 0) + live.reduce((s, x) => s + x.total, 0),
    liveCount: live.length,
  };
}

export function pharmacyOrders(state: DemoState, pharmacyId: Id): Order[] {
  return state.orders.filter((o) => o.pharmacyId === pharmacyId);
}

/** Open online orders (newest first) and how many still wait for the pharmacy to accept. */
export function orderQueue(state: DemoState, pharmacyId: Id) {
  const open = pharmacyOrders(state, pharmacyId)
    .filter(isActive)
    .sort((a, b) => b.placedAt - a.placedAt);
  return {
    open,
    awaiting: open.filter((o) => o.status === "reserved" || o.status === "rx_review").length,
  };
}

export function completedOrders(state: DemoState, pharmacyId: Id): number {
  const live = pharmacyOrders(state, pharmacyId).filter((o) => o.status === "completed").length;
  return (state.account.pharmacyId === pharmacyId ? state.account.baseline.completedOrders : 0) + live;
}

// ---------------------------------------------------------------- seeded history

/** Deterministic pseudo-random in [0, 1) for a day index (stable across reloads). */
const noise = (i: number) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Seeded daily sales (paisa) for `days` days before today (oldest first). Fridays dip. */
export function seededDailySales(now: number, days: number, offsetDays = 0): number[] {
  const out: number[] = [];
  for (let i = days; i >= 1; i--) {
    const at = startOfDay(now) - (i + offsetDays) * DAY;
    const dayIndex = Math.floor(at / DAY);
    const friday = new Date(at).getDay() === 5;
    const base = friday ? 4200 : 5600;
    const amount = base + Math.round(noise(dayIndex) * 900) - (offsetDays ? 350 : 0);
    out.push(amount * 100);
  }
  return out;
}

/** Simulated 14-day forecast (paisa) — clearly labelled as simulated in the UI. */
export function simulatedForecast(now: number, days = 14): number[] {
  const out: number[] = [];
  for (let i = 1; i <= days; i++) {
    const at = startOfDay(now) + i * DAY;
    const friday = new Date(at).getDay() === 5;
    out.push((friday ? 4600 : 6000 + Math.round(noise(i + 1000) * 400)) * 100);
  }
  return out;
}

/** Demo "fast moving" SKUs (top sellers in the seeded history). */
export const FAST_MOVING = [
  "paracetamol-500",
  "ors-sachet",
  "cetirizine-10",
  "omeprazole-20",
  "amlodipine-5",
];

export const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/** Seeded 30-day top products (units, paisa, turnover ×) — on-hand is always read live. */
export const ANALYTICS_TOP = [
  { variantId: "paracetamol-500", units: 1840, sales: 368_000, turnover: 6.1 },
  { variantId: "ors-sachet", units: 612, sales: 367_200, turnover: 4.8 },
  { variantId: "omeprazole-20", units: 410, sales: 287_000, turnover: 3.9 },
  { variantId: "cetirizine-10", units: 520, sales: 156_000, turnover: 3.2 },
  { variantId: "metformin-500", units: 380, sales: 152_000, turnover: 5.6 },
];

/** Seeded weekly counts of SKUs below reorder level (W1–W3); W4 is the live count. */
export const LOW_STOCK_WEEKS = [9, 11, 8];

/** Average basket used to derive order counts from seeded sales (৳144). */
export const AVG_BASKET = 14_400;

/** P06 KPIs for a period: seeded history + today's live sales. */
export function analyticsSummary(state: DemoState, pharmacyId: Id, now: number, days: number) {
  const daily = [...seededDailySales(now, days - 1), salesToday(state, pharmacyId, now).total];
  const total = sum(daily);
  const previous = sum(seededDailySales(now, days, days));
  const orders = Math.round(total / AVG_BASKET);
  const onlineOrders = Math.round(orders * 0.183);
  return {
    daily,
    total,
    previous,
    changePct: previous ? Math.round(((total - previous) / previous) * 1000) / 10 : 0,
    orders,
    posOrders: orders - onlineOrders,
    onlineOrders,
    basket: orders ? Math.round(total / orders / 100) * 100 : 0,
  };
}
