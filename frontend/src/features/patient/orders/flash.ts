/**
 * One-shot message handed from checkout (U05) to the orders screen (U06) across a client-side
 * navigation ("Order placed · 20 tablets reserved at Riverside"). Module memory only: a reload
 * or a shared link never replays it.
 */
export type OrdersFlash = { kind: "placed" | "existing"; orderId: string };

let pending: OrdersFlash | null = null;

export function setOrdersFlash(flash: OrdersFlash) {
  pending = flash;
}

/** The pending flash if it belongs to `orderId` (non-destructive: safe in state initialisers). */
export function peekOrdersFlash(orderId: string | null): OrdersFlash | null {
  return pending && pending.orderId === orderId ? pending : null;
}

export function clearOrdersFlash() {
  pending = null;
}
