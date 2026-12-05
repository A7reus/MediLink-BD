/** P04 online-orders view model — pure derivations from the shared demo state. */
import { isActive } from "@/domain/medicine/orders";
import type { DemoState, Id, Order, OrderStatus } from "@/domain/types";

export type QueueTab = "open" | "rx" | "ready" | "completed" | "cancelled";
export type MethodFilter = "all" | "courier" | "pickup";

const CLOSED: OrderStatus[] = ["cancelled", "rejected", "expired"];
/** The "Open" tab is today's queue: active orders plus ones settled in the last 12 h (Figma 31:2477). */
const OPEN_WINDOW_MS = 12 * 3_600_000;

const lastAt = (o: Order) => o.timeline[o.timeline.length - 1]?.at ?? o.placedAt;

export function inTab(o: Order, tab: QueueTab, now: number): boolean {
  switch (tab) {
    case "open":
      return isActive(o) || now - lastAt(o) <= OPEN_WINDOW_MS;
    case "rx":
      return o.status === "rx_review";
    case "ready":
      return o.status === "ready" || o.status === "dispatched";
    case "completed":
      return o.status === "completed";
    case "cancelled":
      return CLOSED.includes(o.status);
  }
}

export function pharmacyOrders(state: DemoState, pharmacyId: Id): Order[] {
  return state.orders.filter((o) => o.pharmacyId === pharmacyId).sort((a, b) => b.placedAt - a.placedAt);
}

/**
 * Tab counts. "Completed" adds the seeded aggregate of earlier completed orders
 * (`account.baseline.completedOrders`, Figma "12") to orders completed since the seed.
 */
export function tabCounts(state: DemoState, pharmacyId: Id): Record<QueueTab, number> {
  const orders = pharmacyOrders(state, pharmacyId);
  const completedSinceSeed = orders.filter((o) => o.status === "completed" && lastAt(o) >= state.seededAt);
  return {
    open: orders.filter(isActive).length,
    rx: orders.filter((o) => o.status === "rx_review").length,
    ready: orders.filter((o) => o.status === "ready" || o.status === "dispatched").length,
    completed: state.account.baseline.completedOrders + completedSinceSeed.length,
    cancelled: orders.filter((o) => CLOSED.includes(o.status)).length,
  };
}

export function queue(
  state: DemoState,
  pharmacyId: Id,
  opts: { tab: QueueTab; method: MethodFilter; q: string; now: number },
): Order[] {
  const q = opts.q.trim().toLowerCase();
  return pharmacyOrders(state, pharmacyId).filter(
    (o) =>
      inTab(o, opts.tab, opts.now) &&
      (opts.method === "all" || o.fulfilment === opts.method) &&
      (!q || o.id.toLowerCase().includes(q)),
  );
}

/** "21m", "1h 05m", "3h" — order age in the queue. */
export function ageLabel(placedAt: number, now: number): string {
  const mins = Math.max(0, Math.floor((now - placedAt) / 60_000));
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h >= 24) return `${Math.floor(h / 24)}d`;
  return m ? `${h}h ${String(m).padStart(2, "0")}m` : `${h}h`;
}

/** Initials-style mask shown to the pharmacy: "Rahim A." → "R*** A***". */
export function maskName(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `${w[0]?.toUpperCase() ?? ""}***`)
    .join(" ");
}

/** Mock courier reference — the same value `transitionOrder` stores on dispatch. */
export const courierRefFor = (orderId: string) => `SF-DEMO-${87171 + Number(orderId.slice(-4))}`;

const HALF_HOUR = 30 * 60_000;
const ceilHalfHour = (t: number) => Math.ceil(t / HALF_HOUR) * HALF_HOUR;

/** Courier pickup slot after acceptance (11:38 → 12:00–12:30). */
export function pickupSlot(acceptedAt: number): [number, number] {
  const start = ceilHalfHour(acceptedAt + 15 * 60_000);
  return [start, start + HALF_HOUR];
}

/** Delivery ETA window after dispatch (12:05 → 1:30–2:30). */
export function deliveryEta(dispatchedAt: number): [number, number] {
  const start = ceilHalfHour(dispatchedAt + 60 * 60_000);
  return [start, start + 2 * HALF_HOUR];
}

export const eventAt = (o: Order, status: OrderStatus) =>
  [...o.timeline].reverse().find((e) => e.status === status)?.at;

/** First name + initial ("Rahim Ahmed" → "Rahim A."). */
export function shortName(full: string): string {
  const [first, ...rest] = full.split(/\s+/);
  const last = rest[rest.length - 1];
  return last ? `${first} ${last[0]}.` : first;
}
