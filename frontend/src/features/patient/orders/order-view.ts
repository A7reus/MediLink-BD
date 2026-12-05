/**
 * Pure view model for U06 (orders list / tracking). Everything shown is derived from the order's
 * status and `timeline`, so pharmacy-portal transitions (P04) re-render the patient view as-is.
 */
import type { BadgeTone } from "@/components/ui/Badge";
import type { TimelineStatus } from "@/components/ui/Timeline";
import { formatBDT } from "@/domain/core";
import { orderTotal } from "@/domain/medicine/orders";
import type { DemoState, Locale, MedicineVariant, Order, OrderStatus, Pharmacy } from "@/domain/types";
import type { TFunction } from "@/i18n";
import {
  dayTimeLabel,
  etaLabel,
  localMoney,
  medicineName,
  quantityLabel,
  shortPharmacyName,
  timeLabel,
} from "@/i18n/medicine";

const MIN = 60_000;
const QUARTER = 15 * MIN;

export const STATUS_TONE: Record<OrderStatus, BadgeTone> = {
  rx_review: "warning",
  reserved: "info",
  accepted: "info",
  ready: "brand",
  dispatched: "warning",
  completed: "success",
  rejected: "critical",
  cancelled: "neutral",
  expired: "neutral",
};

export const money = (paisa: number, locale: Locale) => localMoney(formatBDT(paisa), locale);

/** Stable 4-digit pickup code shown at the counter (demo; derived from the order id). */
export function pickupCode(orderId: string): string {
  const h = [...orderId].reduce((acc, c) => (acc * 33 + c.charCodeAt(0)) % 9000, 17);
  return String(h + 1000);
}

/** Stable fake 4-digit suffix for the pharmacy's demo phone number. */
export function demoPhoneSuffix(id: string): string {
  return String([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9000, 7) + 1000);
}

const roundQuarter = (ts: number) => Math.round(ts / QUARTER) * QUARTER;

/** Mock courier ETA window after dispatch: 1.5–2.5 h, on the quarter hour ("1:30–2:30 pm"). */
export function etaWindow(dispatchedAt: number): { from: number; to: number } {
  return { from: roundQuarter(dispatchedAt + 90 * MIN), to: roundQuarter(dispatchedAt + 150 * MIN) };
}

/** Time of the latest timeline event with this status. */
export function eventAt(order: Order, status: OrderStatus): number | undefined {
  for (let i = order.timeline.length - 1; i >= 0; i--)
    if (order.timeline[i].status === status) return order.timeline[i].at;
  return undefined;
}

export interface OrderContext {
  order: Order;
  pharmacy: Pharmacy | undefined;
  variant: MedicineVariant | undefined;
}

export function orderContext(state: DemoState, order: Order): OrderContext {
  return {
    order,
    pharmacy: state.pharmacies.find((p) => p.id === order.pharmacyId),
    variant: state.variants.find((v) => v.id === order.items[0]?.variantId),
  };
}

export interface ViewOpts {
  t: TFunction;
  locale: Locale;
  now: number;
  /** Web composition (28:5164) prefixes the first step with the day ("Today 11:31 am"). */
  web?: boolean;
}

export const pharmacyShort = (c: OrderContext) => shortPharmacyName(c.pharmacy?.name ?? "");

/** "20 tablets" for the order's first line. */
export function orderQty(c: OrderContext, locale: Locale): string {
  const item = c.order.items[0];
  return c.variant ? quantityLabel(item.qty, c.variant.unit, locale) : String(item.qty);
}

export const orderName = (c: OrderContext, locale: Locale) =>
  c.variant ? medicineName(c.variant, locale) : "";

export type Step = { status: TimelineStatus; title: string; time: string };

/** Identity of a timeline step for in-place change motion: a new status or title is a new step. */
export const stepKey = (s: Pick<Step, "status" | "title">) => `${s.status}|${s.title}`;

/** Timeline steps for U06 — done / current / upcoming, or the failure branch. */
export function orderSteps(c: OrderContext, o: ViewOpts): Step[] {
  const { t, locale, now, web } = o;
  const order = c.order;
  const short = pharmacyShort(c);
  const courier = order.fulfilment === "courier";
  const sameDay = (ts: number) => new Date(ts).toDateString() === new Date(now).toDateString();
  const at = (ts: number | undefined, first = false) =>
    ts === undefined
      ? "—"
      : !sameDay(ts) || (web && first)
        ? dayTimeLabel(ts, now, locale)
        : timeLabel(ts, locale);
  const s = order.status;
  const steps: Step[] = [];

  steps.push({
    status: "done",
    title: order.rx.required ? t("orders.tlPlacedQty", { qty: orderQty(c, locale) }) : t("orders.tlPlaced"),
    time: at(order.placedAt, true),
  });
  if (order.rx.required)
    steps.push(
      s === "rx_review"
        ? {
            status: "current",
            title: t("orders.tlRxReview"),
            time: t("orders.tlRxReviewHint", { pharmacy: short }),
          }
        : {
            status: "done",
            title: t("orders.tlRxReview"),
            time: at(eventAt(order, "rx_review") ?? order.placedAt),
          },
    );

  // Failure branches: what happened, then the red step.
  if (s === "cancelled" || s === "rejected" || s === "expired") {
    const accepted = eventAt(order, "accepted");
    if (accepted !== undefined)
      steps.push({ status: "done", title: t("orders.tlAccepted", { pharmacy: short }), time: at(accepted) });
    const title =
      s === "cancelled"
        ? t("orders.tlCancelled")
        : s === "expired"
          ? t("orders.tlExpired")
          : order.rx.status === "rejected"
            ? t("orders.tlRxRejected")
            : t("orders.tlRejected", { pharmacy: short });
    steps.push({ status: "failed", title, time: at(eventAt(order, s)) });
    return steps;
  }

  // Accepted by the pharmacy.
  const acceptedAt = eventAt(order, "accepted");
  if (s === "reserved")
    steps.push({
      status: "current",
      title: t("orders.tlWaiting", { pharmacy: short }),
      time: t("orders.tlWaitingHint"),
    });
  else if (s === "rx_review")
    steps.push({ status: "upcoming", title: t("orders.tlAccepted", { pharmacy: short }), time: "—" });
  else
    steps.push({ status: "done", title: t("orders.tlAccepted", { pharmacy: short }), time: at(acceptedAt) });

  const completedAt = eventAt(order, "completed");
  if (courier) {
    const ref = order.courierRef ?? "";
    const dispatchedAt = eventAt(order, "dispatched");
    if (s === "dispatched" && dispatchedAt !== undefined) {
      const eta = etaWindow(dispatchedAt);
      const from = timeLabel(eta.from, locale);
      const to = timeLabel(eta.to, locale);
      steps.push({
        status: "current",
        title: t("orders.tlDispatched", { ref }),
        time: t("orders.tlDispatchedEta", {
          time: at(dispatchedAt),
          // "1:30–2:30 pm": drop the first meridiem when both ends share it (EN).
          from: locale === "en" && from.slice(-2) === to.slice(-2) ? from.slice(0, -3) : from,
          to,
        }),
      });
    } else if (s === "completed" && ref)
      steps.push({ status: "done", title: t("orders.tlDispatched", { ref }), time: at(dispatchedAt) });
    else steps.push({ status: "upcoming", title: t("orders.tlCourierPending"), time: "—" });

    if (s === "completed")
      steps.push({
        status: "done",
        title: web && order.payment === "cod" ? t("orders.tlDeliveredCash") : t("orders.tlDeliveredDone"),
        time: at(completedAt),
      });
    else
      steps.push({
        status: "upcoming",
        title: t("orders.tlDelivered"),
        time:
          s === "dispatched" || !c.pharmacy?.courier
            ? "—"
            : t("orders.tlDeliveredEst", {
                eta: etaLabel(c.pharmacy.courier.eta, locale, true).replace(",", ""),
              }),
      });
    return steps;
  }

  // Pickup.
  const code = pickupCode(order.id);
  const readyAt = eventAt(order, "ready");
  if (s === "ready")
    steps.push({
      status: "current",
      title: t("orders.tlReadyDone", { code }),
      time: order.holdExpiresAt
        ? t("orders.tlCollectBy", { time: timeLabel(order.holdExpiresAt, locale) })
        : "—",
    });
  else if (s === "completed")
    steps.push({
      status: "done",
      title: t("orders.tlReadyDone", { code }),
      time: at(readyAt ?? completedAt),
    });
  else steps.push({ status: "upcoming", title: t("orders.tlReady"), time: "—" });

  if (s === "completed")
    steps.push({ status: "done", title: t("orders.tlPickedUpDone"), time: at(completedAt) });
  else
    steps.push({
      status: "upcoming",
      title: t("orders.tlPickedUp"),
      time: order.holdExpiresAt
        ? t("orders.tlCollectBy", { time: timeLabel(order.holdExpiresAt, locale) })
        : "—",
    });
  return steps;
}

/** "Cash on delivery · ৳100 incl. ৳60 courier" / "Pay at pickup · ৳40" / wallet (mock). */
export function paymentLine(c: OrderContext, t: TFunction, locale: Locale): string {
  const total = money(orderTotal(c.order), locale);
  if (c.order.payment === "wallet") return t("orders.payWallet", { total });
  if (c.order.fulfilment === "courier")
    return t("orders.payCod", { total, fee: money(c.order.courierFee, locale) });
  return t("orders.payPickup", { total });
}

/** Lower-case method for "Total · cash on delivery". */
export function methodLabel(order: Order, t: TFunction): string {
  if (order.payment === "wallet") return t("checkout.methodWallet");
  return order.fulfilment === "courier" ? t("checkout.methodCod") : t("checkout.methodPickup");
}

/** Last status change the patient didn't make (for the live announcement). */
export function lastEvent(order: Order) {
  return order.timeline[order.timeline.length - 1];
}
