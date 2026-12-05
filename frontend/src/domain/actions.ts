import * as blood from "./blood/blood";
import { type Ctx, ok, type Result } from "./core";
import * as orders from "./medicine/orders";
import * as ops from "./medicine/pharmacy-ops";
import type { DemoState, Id, Locale, PatientProfile, Plan } from "./types";

/** Every state change in the demo is one of these actions (API-shaped, serialisable). */
export type Action =
  | { type: "order/create"; input: orders.CreateOrderInput }
  | { type: "order/transition"; orderId: Id; action: orders.OrderAction }
  | { type: "pos/complete"; input: ops.CompleteSaleInput }
  | { type: "inventory/adjust"; input: ops.AdjustStockInput }
  | { type: "po/place"; input: ops.PlacePOInput }
  | { type: "po/receive"; poId: Id }
  | { type: "plan/change"; plan: Plan }
  | { type: "blood/create"; input: blood.CreateRequestInput }
  | { type: "blood/cancel"; requestId: Id; by: "patient" | "facility" }
  | { type: "blood/expire"; requestId: Id }
  | { type: "blood/expand"; requestId: Id; radiusKm: number }
  | { type: "blood/verify"; requestId: Id }
  | { type: "blood/reject"; requestId: Id; reason: string }
  | { type: "blood/schedule"; responseId: Id; appointmentAt: number }
  | { type: "blood/defer"; responseId: Id }
  | { type: "blood/confirm"; responseId: Id }
  | { type: "blood/respond"; requestId: Id; donorId: Id; answer: "accept" | "decline" }
  | { type: "blood/withdraw"; requestId: Id; donorId: Id }
  | { type: "blood/stock-adjust"; input: blood.AdjustBloodInput }
  | { type: "donor/set"; donorId: Id; patch: { available?: boolean; optedIn?: boolean } }
  | {
      type: "profile/update";
      patch: Partial<Omit<PatientProfile, "donorId" | "privacy">> & {
        privacy?: Partial<PatientProfile["privacy"]>;
      };
    }
  | { type: "profile/locale"; locale: Locale }
  | { type: "profile/recent-search"; term: string };

export function applyAction(state: DemoState, action: Action, ctx: Ctx): Result {
  switch (action.type) {
    case "order/create":
      return orders.createOrder(state, action.input, ctx);
    case "order/transition":
      return orders.transitionOrder(state, action.orderId, action.action, ctx);
    case "pos/complete":
      return ops.completeSale(state, action.input, ctx);
    case "inventory/adjust":
      return ops.adjustStock(state, action.input, ctx);
    case "po/place":
      return ops.placePurchaseOrder(state, action.input, ctx);
    case "po/receive":
      return ops.receivePurchaseOrder(state, action.poId, ctx);
    case "plan/change":
      return ops.changePlan(state, action.plan, ctx);
    case "blood/create":
      return blood.createBloodRequest(state, action.input, ctx);
    case "blood/cancel":
      return blood.cancelBloodRequest(state, action.requestId, action.by, ctx);
    case "blood/expire":
      return blood.expireBloodRequest(state, action.requestId, ctx);
    case "blood/expand":
      return blood.expandRadius(state, action.requestId, action.radiusKm, ctx);
    case "blood/verify":
      return blood.verifyBloodRequest(state, action.requestId, ctx);
    case "blood/reject":
      return blood.rejectBloodRequest(state, action.requestId, action.reason, ctx);
    case "blood/schedule":
      return blood.scheduleDonor(state, action.responseId, action.appointmentAt, ctx);
    case "blood/defer":
      return blood.deferDonor(state, action.responseId, ctx);
    case "blood/confirm":
      return blood.confirmDonation(state, action.responseId, ctx);
    case "blood/respond":
      return blood.respondToRequest(state, action.requestId, action.donorId, action.answer, ctx);
    case "blood/withdraw":
      return blood.withdrawCommitment(state, action.requestId, action.donorId, ctx);
    case "blood/stock-adjust":
      return blood.adjustBloodStock(state, action.input, ctx);
    case "donor/set":
      return blood.setDonorAvailability(state, action.donorId, action.patch);
    case "profile/update": {
      const { privacy, ...rest } = action.patch;
      return ok({
        ...state,
        profile: { ...state.profile, ...rest, privacy: { ...state.profile.privacy, ...privacy } },
      });
    }
    case "profile/locale":
      return ok({ ...state, profile: { ...state.profile, locale: action.locale } });
    case "profile/recent-search": {
      const term = action.term.trim();
      if (!term) return ok(state);
      const recent = [
        term,
        ...state.profile.recentSearches.filter((t) => t.toLowerCase() !== term.toLowerCase()),
      ].slice(0, 4);
      return ok({ ...state, profile: { ...state.profile, recentSearches: recent } });
    }
  }
}

/** Time-driven background rules (hold expiry, request expiry, simulated volunteers). Pure. */
export function tick(state: DemoState, ctx: Ctx): DemoState {
  let s = orders.expireStaleHolds(state, ctx);
  for (const r of s.requests) {
    if (blood.isOpen(r) && r.neededBy < ctx.now) {
      const res = blood.expireBloodRequest(s, r.id, ctx);
      if (res.ok) s = res.state;
    }
  }
  s = blood.runSimulatedVolunteers(s, ctx);
  return s;
}
