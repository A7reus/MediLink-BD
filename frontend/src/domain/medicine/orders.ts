import { type Ctx, fail, isPositiveInt, ok, pad, remember, type Result } from "../core";
import type {
  DemoState,
  Fulfilment,
  Id,
  Order,
  OrderAddress,
  OrderStatus,
  PaymentMethod,
  Reservation,
  StockAdjustment,
} from "../types";
import { consumeFEFO, stockLevel } from "./stock";

export interface CreateOrderInput {
  clientToken: string;
  pharmacyId: Id;
  variantId: Id;
  qty: number;
  fulfilment: Fulfilment;
  payment: PaymentMethod;
  address?: OrderAddress;
  /** File name of the *sample* prescription chosen in the demo (never real content). */
  prescription?: string;
  /** Unit price the patient saw; a different current price fails revalidation. */
  expectedUnitPrice?: number;
}

export const SERVICE_FEE = 0;

export interface Quote {
  unitPrice: number;
  medicine: number;
  courierFee: number;
  serviceFee: number;
  total: number;
  available: number;
  courierEligible: boolean;
  rxRequired: boolean;
}

export function quote(
  state: DemoState,
  pharmacyId: Id,
  variantId: Id,
  qty: number,
  fulfilment: Fulfilment,
  now: number,
): Quote | null {
  const p = state.pharmacies.find((x) => x.id === pharmacyId);
  const v = state.variants.find((x) => x.id === variantId);
  if (!p || !v) return null;
  const level = stockLevel(state, pharmacyId, variantId, now);
  const unitPrice = level.price ?? 0;
  const courierEligible = !!p.courier?.available && !v.coldChain;
  const courierFee = fulfilment === "courier" && courierEligible ? p.courier!.fee : 0;
  const medicine = unitPrice * qty;
  return {
    unitPrice,
    medicine,
    courierFee,
    serviceFee: SERVICE_FEE,
    total: medicine + courierFee + SERVICE_FEE,
    available: level.available,
    courierEligible,
    rxRequired: v.rx,
  };
}

/**
 * Checkout: revalidates stock and price, then creates exactly one order and one hold.
 * Repeating the same clientToken is a no-op (duplicate submit guard).
 */
export function createOrder(state: DemoState, input: CreateOrderInput, ctx: Ctx): Result {
  if (state.applied.includes(input.clientToken)) {
    const existing = state.orders.find((o) => o.clientToken === input.clientToken);
    return fail(
      "duplicate",
      "This order was already placed.",
      existing ? { orderId: existing.id } : undefined,
    );
  }
  if (!isPositiveInt(input.qty)) return fail("invalid_quantity", "Enter a whole number of at least 1.");
  const q = quote(state, input.pharmacyId, input.variantId, input.qty, input.fulfilment, ctx.now);
  if (!q) return fail("not_found", "Pharmacy or medicine not found.");
  if (q.available < input.qty)
    return fail("insufficient_stock", "Stock changed while you were checking out.", {
      available: q.available,
      requested: input.qty,
    });
  if (input.expectedUnitPrice !== undefined && input.expectedUnitPrice !== q.unitPrice)
    return fail("validation", "The price changed. Review the new total.", { unitPrice: q.unitPrice });
  if (input.fulfilment === "courier" && !q.courierEligible)
    return fail("validation", "This item is pickup-only.");
  if (
    input.fulfilment === "courier" &&
    (!input.address?.line.trim() || !input.address.recipient.trim() || !input.address.phone.trim())
  )
    return fail("validation", "Add a delivery address.");
  if (q.rxRequired && !input.prescription)
    return fail("rx_required", "Add a prescription (sample) for review.");

  const pharmacy = state.pharmacies.find((p) => p.id === input.pharmacyId)!;
  const id = `ML-ORD-${pad(state.counters.order)}`;
  const status: OrderStatus = q.rxRequired ? "rx_review" : "reserved";
  const reservation: Reservation = {
    id: `RSV-${id}`,
    orderId: id,
    pharmacyId: input.pharmacyId,
    variantId: input.variantId,
    qty: input.qty,
    status: "active",
    createdAt: ctx.now,
  };
  const order: Order = {
    id,
    customer: "me",
    pharmacyId: input.pharmacyId,
    items: [{ variantId: input.variantId, qty: input.qty, unitPrice: q.unitPrice }],
    fulfilment: input.fulfilment,
    courierFee: q.courierFee,
    serviceFee: q.serviceFee,
    payment: input.payment,
    address: input.fulfilment === "courier" ? input.address : undefined,
    rx: q.rxRequired
      ? { required: true, status: "pending", document: input.prescription }
      : { required: false, status: "not_required" },
    status,
    timeline: [
      { status: "reserved", at: ctx.now, by: "patient", note: "placed" },
      ...(q.rxRequired ? [{ status: "rx_review" as const, at: ctx.now, by: "system" as const }] : []),
    ],
    placedAt: ctx.now,
    holdExpiresAt: input.fulfilment === "pickup" ? ctx.now + pharmacy.pickupHoldHours * 3_600_000 : undefined,
    clientToken: input.clientToken,
  };
  const next: DemoState = {
    ...state,
    counters: { ...state.counters, order: state.counters.order + 1 },
    orders: [order, ...state.orders],
    reservations: [...state.reservations, reservation],
  };
  return ok(remember(next, input.clientToken));
}

// ---------------------------------------------------------------- lifecycle

export type OrderAction =
  | { type: "accept" }
  | { type: "approve_rx" }
  | { type: "reject_rx"; reason: string }
  | { type: "reject"; reason: string }
  | { type: "ready" }
  | { type: "dispatch" }
  | { type: "complete" }
  | { type: "cancel" }
  | { type: "expire" }
  /** Patient "Undo" right after cancelling: re-reserves the same items if stock still allows. */
  | { type: "reinstate" };

/** How long after a patient cancellation "Undo" (reinstate) is offered. */
export const UNDO_WINDOW_MS = 2 * 60_000;

/** Allowed transitions. Anything not listed is rejected. */
const TRANSITIONS: Record<
  OrderAction["type"],
  { from: OrderStatus[]; to: OrderStatus; by: "patient" | "pharmacy" | "system" }
> = {
  accept: { from: ["reserved"], to: "accepted", by: "pharmacy" },
  approve_rx: { from: ["rx_review"], to: "accepted", by: "pharmacy" },
  reject_rx: { from: ["rx_review"], to: "rejected", by: "pharmacy" },
  reject: { from: ["reserved", "rx_review", "accepted"], to: "rejected", by: "pharmacy" },
  ready: { from: ["accepted"], to: "ready", by: "pharmacy" },
  dispatch: { from: ["accepted"], to: "dispatched", by: "pharmacy" },
  complete: { from: ["ready", "dispatched"], to: "completed", by: "pharmacy" },
  cancel: { from: ["reserved", "rx_review", "accepted"], to: "cancelled", by: "patient" },
  expire: { from: ["reserved", "accepted", "ready"], to: "expired", by: "system" },
  // `to` is the status the order had before the cancellation (see `reinstateTarget`).
  reinstate: { from: ["cancelled"], to: "reserved", by: "patient" },
};

/** Status to restore on Undo: the one just before the patient's cancellation, if still undoable. */
export function reinstateTarget(order: Order, now: number): OrderStatus | null {
  if (order.status !== "cancelled") return null;
  const last = order.timeline[order.timeline.length - 1];
  if (!last || last.status !== "cancelled" || last.by !== "patient") return null;
  if (now - last.at > UNDO_WINDOW_MS) return null;
  const before = order.timeline[order.timeline.length - 2]?.status;
  return before && ["reserved", "rx_review", "accepted"].includes(before) ? before : null;
}

export const canTransition = (order: Order, action: OrderAction["type"]) => {
  const t = TRANSITIONS[action];
  if (!t.from.includes(order.status)) return false;
  if (action === "ready" && order.fulfilment !== "pickup") return false;
  if (action === "dispatch" && order.fulfilment !== "courier") return false;
  return true;
};

export function transitionOrder(state: DemoState, orderId: Id, action: OrderAction, ctx: Ctx): Result {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) return fail("not_found", `Order ${orderId} not found.`);
  if (!canTransition(order, action.type))
    return fail(
      "invalid_transition",
      `Can't ${action.type.replace("_", " ")} an order that is ${order.status.replace("_", " ")}.`,
    );
  const t = TRANSITIONS[action.type];
  const hold =
    state.reservations.find((r) => r.orderId === orderId && r.status === "active") ??
    state.reservations.find((r) => r.orderId === orderId);

  let reservations = state.reservations;
  let batches = state.batches;
  let adjustments = state.adjustments;

  const settle = (status: "consumed" | "released") => {
    if (!hold || hold.status !== "active") return; // exactly once
    reservations = reservations.map((r) => (r.id === hold.id ? { ...r, status, settledAt: ctx.now } : r));
  };

  if (["reject_rx", "reject", "cancel", "expire"].includes(action.type)) settle("released");

  if (action.type === "reinstate") {
    const target = reinstateTarget(order, ctx.now);
    if (!target) return fail("invalid_transition", "This cancellation can no longer be undone.");
    const item = order.items[0];
    const level = stockLevel(state, order.pharmacyId, item.variantId, ctx.now);
    if (level.available < item.qty)
      return fail("insufficient_stock", "The stock was taken in the meantime.", {
        available: level.available,
        requested: item.qty,
      });
    const pharmacy = state.pharmacies.find((p) => p.id === order.pharmacyId);
    const n = state.reservations.filter((r) => r.orderId === orderId).length;
    const restored: Order = {
      ...order,
      status: target,
      holdExpiresAt:
        order.fulfilment === "pickup" && pharmacy
          ? ctx.now + pharmacy.pickupHoldHours * 3_600_000
          : order.holdExpiresAt,
      timeline: [...order.timeline, { status: target, at: ctx.now, by: "patient", note: "reinstated" }],
    };
    return ok({
      ...state,
      orders: state.orders.map((o) => (o.id === orderId ? restored : o)),
      reservations: [
        ...state.reservations,
        {
          id: `RSV-${orderId}-R${n}`,
          orderId,
          pharmacyId: order.pharmacyId,
          variantId: item.variantId,
          qty: item.qty,
          status: "active",
          createdAt: ctx.now,
        },
      ],
    });
  }

  if (action.type === "complete") {
    if (!hold || hold.status !== "active")
      return fail("invalid_transition", "No active hold for this order.");
    const used = consumeFEFO(batches, hold.pharmacyId, hold.variantId, hold.qty, ctx.now);
    if (!used) return fail("insufficient_stock", "Held stock is no longer on hand. Adjust inventory first.");
    batches = used.batches;
    settle("consumed");
    adjustments = [
      ...adjustments,
      ...used.used.map((u, i): StockAdjustment => ({
        id: `ADJ-${state.counters.seq + i}`,
        pharmacyId: hold.pharmacyId,
        batchId: u.batchId,
        variantId: hold.variantId,
        delta: -u.qty,
        reason: `Order ${orderId} completed`,
        at: ctx.now,
        source: "order",
      })),
    ];
  }

  const reason = "reason" in action ? action.reason.trim() : undefined;
  if ((action.type === "reject" || action.type === "reject_rx") && !reason)
    return fail("validation", "Add a reason for the patient.");

  const updated: Order = {
    ...order,
    status: t.to,
    reason: reason ?? order.reason,
    rx:
      action.type === "approve_rx"
        ? { ...order.rx, status: "approved" }
        : action.type === "reject_rx"
          ? { ...order.rx, status: "rejected" }
          : order.rx,
    courierRef:
      action.type === "dispatch" ? `SF-DEMO-${87171 + Number(order.id.slice(-4))}` : order.courierRef,
    timeline: [...order.timeline, { status: t.to, at: ctx.now, by: t.by, note: reason }],
  };
  return ok({
    ...state,
    counters: { ...state.counters, seq: state.counters.seq + 4 },
    orders: state.orders.map((o) => (o.id === orderId ? updated : o)),
    reservations,
    batches,
    adjustments,
  });
}

export const ACTIVE_STATUSES: OrderStatus[] = ["rx_review", "reserved", "accepted", "ready", "dispatched"];
export const isActive = (o: Order) => ACTIVE_STATUSES.includes(o.status);

/** U06 tab an order belongs to: Active / Completed / Cancelled (rejected and expired count as cancelled). */
export type OrderBucket = "active" | "completed" | "cancelled";
export const orderBucket = (o: Order): OrderBucket =>
  isActive(o) ? "active" : o.status === "completed" ? "completed" : "cancelled";

/** The demo patient's orders, newest first. */
export const myOrders = (state: DemoState): Order[] =>
  state.orders.filter((o) => o.customer === "me").sort((a, b) => b.placedAt - a.placedAt);
export const orderTotal = (o: Order) =>
  o.items.reduce((s, i) => s + i.qty * i.unitPrice, 0) + o.courierFee + o.serviceFee;

/** Expire pickup holds whose time has passed (called by the store ticker). */
export function expireStaleHolds(state: DemoState, ctx: Ctx): DemoState {
  let s = state;
  for (const o of state.orders) {
    if (
      o.holdExpiresAt &&
      o.holdExpiresAt < ctx.now &&
      canTransition(o, "expire") &&
      o.fulfilment === "pickup" &&
      o.status !== "accepted"
    ) {
      const r = transitionOrder(s, o.id, { type: "expire" }, ctx);
      if (r.ok) s = r.state;
    }
  }
  return s;
}
