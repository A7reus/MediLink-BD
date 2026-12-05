import { type Ctx, fail, isPositiveInt, ok, pad, remember, type Result } from "../core";
import type {
  DemoState,
  Id,
  InventoryBatch,
  Plan,
  PurchaseOrder,
  Sale,
  SaleLine,
  StockAdjustment,
} from "../types";
import { consumeFEFO, isSellable, stockLevel } from "./stock";

// ---------------------------------------------------------------- POS

export interface CartLine {
  variantId: Id;
  qty: number;
}

export interface CartLineCheck {
  variantId: Id;
  qty: number;
  available: number;
  unitPrice: number;
  ok: boolean;
  problem?: "invalid_quantity" | "insufficient_stock" | "out_of_stock";
}

/** Validate a POS cart against unreserved, sellable stock (reserved online stock can't be sold). */
export function checkCart(state: DemoState, pharmacyId: Id, lines: CartLine[], now: number): CartLineCheck[] {
  const totals = new Map<Id, number>();
  for (const l of lines)
    totals.set(l.variantId, (totals.get(l.variantId) ?? 0) + (Number.isFinite(l.qty) ? l.qty : 0));
  return lines.map((l) => {
    const level = stockLevel(state, pharmacyId, l.variantId, now);
    const base = {
      variantId: l.variantId,
      qty: l.qty,
      available: level.available,
      unitPrice: level.price ?? 0,
    };
    if (!isPositiveInt(l.qty)) return { ...base, ok: false, problem: "invalid_quantity" as const };
    if (level.available === 0) return { ...base, ok: false, problem: "out_of_stock" as const };
    if ((totals.get(l.variantId) ?? 0) > level.available)
      return { ...base, ok: false, problem: "insufficient_stock" as const };
    return { ...base, ok: true };
  });
}

export interface CompleteSaleInput {
  clientToken: string;
  pharmacyId: Id;
  lines: CartLine[];
  discountPct: number;
  payment: "cash" | "wallet";
  cashReceived?: number;
  /** Pharmacist confirmed the prescription check for Rx lines. */
  rxChecked: boolean;
}

export function saleTotals(
  state: DemoState,
  pharmacyId: Id,
  lines: CartLine[],
  discountPct: number,
  now: number,
) {
  const subtotal = lines.reduce(
    (s, l) => s + (stockLevel(state, pharmacyId, l.variantId, now).price ?? 0) * (l.qty || 0),
    0,
  );
  const discount = Math.round((subtotal * Math.min(Math.max(discountPct, 0), 100)) / 100);
  return { subtotal, discount, total: subtotal - discount };
}

/** Counter sale: deducts unreserved sellable stock exactly once (idempotent per clientToken). */
export function completeSale(state: DemoState, input: CompleteSaleInput, ctx: Ctx): Result {
  if (state.applied.includes(input.clientToken)) return fail("duplicate", "This sale was already completed.");
  if (!input.lines.length) return fail("validation", "Add at least one item.");
  const checks = checkCart(state, input.pharmacyId, input.lines, ctx.now);
  const bad = checks.find((c) => !c.ok);
  if (bad)
    return fail(
      bad.problem === "invalid_quantity" ? "invalid_quantity" : "insufficient_stock",
      "Fix the highlighted quantity.",
      {
        variantId: bad.variantId,
        available: bad.available,
      },
    );
  const rxLine = input.lines.find((l) => state.variants.find((v) => v.id === l.variantId)?.rx);
  if (rxLine && !input.rxChecked)
    return fail("rx_required", "Confirm the pharmacist prescription check for Rx items.");

  const { subtotal, total } = saleTotals(state, input.pharmacyId, input.lines, input.discountPct, ctx.now);
  if (input.payment === "cash" && (input.cashReceived ?? 0) < total)
    return fail("validation", "Cash received is less than the total.");

  let batches = state.batches;
  let seq = state.counters.seq;
  const adjustments: StockAdjustment[] = [];
  const saleLines: SaleLine[] = [];
  const id = `INV-DEMO-${pad(state.counters.invoice)}`;
  for (const l of input.lines) {
    const used = consumeFEFO(batches, input.pharmacyId, l.variantId, l.qty, ctx.now);
    if (!used) return fail("insufficient_stock", "Stock changed. Review the cart.");
    batches = used.batches;
    const unitPrice = stockLevel(state, input.pharmacyId, l.variantId, ctx.now).price ?? 0;
    saleLines.push({
      variantId: l.variantId,
      qty: l.qty,
      unitPrice,
      batchNos: used.used.map((u) => u.batchNo),
    });
    for (const u of used.used)
      adjustments.push({
        id: `ADJ-${seq++}`,
        pharmacyId: input.pharmacyId,
        batchId: u.batchId,
        variantId: l.variantId,
        delta: -u.qty,
        reason: `POS sale ${id}`,
        at: ctx.now,
        source: "pos",
      });
  }
  const sale: Sale = {
    id,
    pharmacyId: input.pharmacyId,
    lines: saleLines,
    subtotal,
    discountPct: input.discountPct,
    total,
    payment: input.payment,
    cashReceived: input.payment === "cash" ? input.cashReceived : undefined,
    change: input.payment === "cash" ? (input.cashReceived ?? 0) - total : undefined,
    at: ctx.now,
    clientToken: input.clientToken,
  };
  return ok(
    remember(
      {
        ...state,
        counters: { ...state.counters, invoice: state.counters.invoice + 1, seq },
        batches,
        sales: [sale, ...state.sales],
        adjustments: [...state.adjustments, ...adjustments],
      },
      input.clientToken,
    ),
  );
}

// ---------------------------------------------------------------- inventory adjustment

export interface AdjustStockInput {
  batchId: Id;
  /** New on-hand quantity for the batch (whole units, ≥ 0). */
  newOnHand: number;
  reason: string;
  price?: number;
  listed?: boolean;
  reorderLevel?: number;
}

/**
 * Manual stock edit with an audit reason. Rejects negative stock and edits that
 * would leave less sellable stock than is reserved by active orders.
 */
export function adjustStock(state: DemoState, input: AdjustStockInput, ctx: Ctx): Result {
  const b = state.batches.find((x) => x.id === input.batchId);
  if (!b) return fail("not_found", "Batch not found.");
  if (!Number.isInteger(input.newOnHand) || input.newOnHand < 0)
    return fail("invalid_quantity", "On-hand must be a whole number of 0 or more.");
  if (!input.reason.trim()) return fail("validation", "Choose a reason for the adjustment.");
  if (input.price !== undefined && (!Number.isInteger(input.price) || input.price <= 0))
    return fail("validation", "Price must be positive.");
  const updated: InventoryBatch = {
    ...b,
    onHand: input.newOnHand,
    price: input.price ?? b.price,
    listed: input.listed ?? b.listed,
    reorderLevel: input.reorderLevel ?? b.reorderLevel,
    updatedAt: ctx.now,
  };
  const next = { ...state, batches: state.batches.map((x) => (x.id === b.id ? updated : x)) };
  const level = stockLevel(next, b.pharmacyId, b.variantId, ctx.now);
  if (level.sellableOnHand < level.reserved)
    return fail("insufficient_stock", `At least ${level.reserved} units are reserved by online orders.`, {
      reserved: level.reserved,
    });
  const delta = input.newOnHand - b.onHand;
  return ok({
    ...next,
    counters: { ...state.counters, seq: state.counters.seq + 1 },
    adjustments: [
      ...state.adjustments,
      {
        id: `ADJ-${state.counters.seq}`,
        pharmacyId: b.pharmacyId,
        batchId: b.id,
        variantId: b.variantId,
        delta,
        reason: input.reason.trim(),
        at: ctx.now,
        source: "manual",
      },
    ],
  });
}

// ---------------------------------------------------------------- procurement

export interface PlacePOInput {
  clientToken: string;
  pharmacyId: Id;
  distributorId: Id;
  lines: { catalogItemId: Id; packs: number }[];
}

export function poTotals(state: DemoState, distributorId: Id, lines: { catalogItemId: Id; packs: number }[]) {
  const d = state.distributors.find((x) => x.id === distributorId);
  const subtotal = lines.reduce(
    (s, l) => s + (state.catalog.find((c) => c.id === l.catalogItemId)?.pricePerPack ?? 0) * l.packs,
    0,
  );
  const deliveryFee = !d || subtotal >= d.freeDeliveryOver ? 0 : 15000;
  return {
    subtotal,
    deliveryFee,
    total: subtotal + deliveryFee,
    minOrder: d?.minOrder ?? 0,
    meetsMinimum: subtotal >= (d?.minOrder ?? 0),
  };
}

export function placePurchaseOrder(state: DemoState, input: PlacePOInput, ctx: Ctx): Result {
  if (state.applied.includes(input.clientToken))
    return fail("duplicate", "This purchase order was already placed.");
  if (!input.lines.length) return fail("validation", "Add at least one product.");
  for (const l of input.lines) {
    const c = state.catalog.find((x) => x.id === l.catalogItemId);
    if (!c || c.distributorId !== input.distributorId)
      return fail("not_found", "Catalog item not found for this distributor.");
    if (!isPositiveInt(l.packs) || l.packs < c.minPacks)
      return fail("invalid_quantity", `Minimum order is ${c.minPacks}.`, { catalogItemId: c.id });
    if (c.availability === "Out of stock")
      return fail("insufficient_stock", "Item is out of stock at the distributor.");
  }
  const t = poTotals(state, input.distributorId, input.lines);
  if (!t.meetsMinimum)
    return fail("validation", "Order is below the distributor minimum.", { minOrder: t.minOrder });
  const po: PurchaseOrder = {
    id: `PO-DEMO-${pad(state.counters.po)}`,
    pharmacyId: input.pharmacyId,
    distributorId: input.distributorId,
    lines: input.lines,
    subtotal: t.subtotal,
    deliveryFee: t.deliveryFee,
    total: t.total,
    status: "placed",
    placedAt: ctx.now,
  };
  return ok(
    remember(
      {
        ...state,
        counters: { ...state.counters, po: state.counters.po + 1 },
        purchaseOrders: [po, ...state.purchaseOrders],
      },
      input.clientToken,
    ),
  );
}

/** Receive a placed PO into inventory — exactly once. */
export function receivePurchaseOrder(state: DemoState, poId: Id, ctx: Ctx): Result {
  const po = state.purchaseOrders.find((p) => p.id === poId);
  if (!po) return fail("not_found", "Purchase order not found.");
  if (po.status !== "placed") return fail("duplicate", "Stock for this purchase order was already received.");
  let batches = [...state.batches];
  let seq = state.counters.seq;
  const adjustments: StockAdjustment[] = [];
  const expiryDate = new Date(ctx.now);
  const expiry = `${expiryDate.getUTCFullYear() + 2}-${String(expiryDate.getUTCMonth() + 1).padStart(2, "0")}`;
  for (const l of po.lines) {
    const c = state.catalog.find((x) => x.id === l.catalogItemId)!;
    const units = c.unitsPerPack * l.packs;
    const existing = batches.find(
      (b) =>
        b.pharmacyId === po.pharmacyId &&
        b.variantId === c.variantId &&
        isSellable(b, ctx.now) &&
        b.batchNo !== "—",
    );
    const template = batches.find((b) => b.pharmacyId === po.pharmacyId && b.variantId === c.variantId);
    const batch: InventoryBatch = {
      id: `BAT-${po.id}-${c.variantId}`,
      pharmacyId: po.pharmacyId,
      variantId: c.variantId,
      batchNo: `B-${po.id.slice(-4)}${c.variantId.slice(0, 2).toUpperCase()}`,
      onHand: units,
      price: existing?.price ?? template?.price ?? Math.ceil(c.pricePerPack / c.unitsPerPack) * 2,
      expiry,
      listed: true,
      reorderLevel: template?.reorderLevel ?? 10,
      updatedAt: ctx.now,
    };
    // A batch with no stock ("—" placeholder) is replaced by the received batch.
    batches = batches.filter(
      (b) => !(b.pharmacyId === po.pharmacyId && b.variantId === c.variantId && b.batchNo === "—"),
    );
    batches.push(batch);
    adjustments.push({
      id: `ADJ-${seq++}`,
      pharmacyId: po.pharmacyId,
      batchId: batch.id,
      variantId: c.variantId,
      delta: units,
      reason: `Received ${po.id}`,
      at: ctx.now,
      source: "procurement",
    });
  }
  return ok({
    ...state,
    counters: { ...state.counters, seq },
    batches,
    adjustments: [...state.adjustments, ...adjustments],
    purchaseOrders: state.purchaseOrders.map((p) =>
      p.id === po.id ? { ...p, status: "received" as const, receivedAt: ctx.now } : p,
    ),
  });
}

// ---------------------------------------------------------------- plan

export function changePlan(state: DemoState, plan: Plan, ctx: Ctx): Result {
  if (state.account.plan === plan)
    return fail("duplicate", `Already on the ${plan === "pro" ? "Pro" : "Free"} plan.`);
  return ok({ ...state, account: { ...state.account, plan, planChangedAt: ctx.now } });
}
