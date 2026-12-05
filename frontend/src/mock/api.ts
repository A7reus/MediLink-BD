/**
 * MockApi — the API-shaped seam between the UI and the demo world.
 * Today every call applies a pure domain transition to the browser store after a
 * small deterministic delay; a future backend replaces this with HTTP calls using
 * the same request/response types (src/domain/types.ts, src/domain/actions.ts).
 */
import type { Action } from "@/domain/actions";
import type { Result } from "@/domain/core";
import type { CreateOrderInput, OrderAction } from "@/domain/medicine/orders";
import type { AdjustStockInput, CompleteSaleInput, PlacePOInput } from "@/domain/medicine/pharmacy-ops";
import type { AdjustBloodInput, CreateRequestInput } from "@/domain/blood/blood";
import type { Id, Plan } from "@/domain/types";

export interface MockApiOptions {
  dispatch: (action: Action) => Result;
  /** Simulated latency in ms (0 in tests; reduced-motion users get it too — it is short and deterministic). */
  latencyMs?: number;
}

export function createMockApi({ dispatch, latencyMs = 450 }: MockApiOptions) {
  const call = (action: Action) =>
    new Promise<Result>((resolve) => {
      if (latencyMs <= 0) return resolve(dispatch(action));
      setTimeout(() => resolve(dispatch(action)), latencyMs);
    });

  return {
    // medicine
    createOrder: (input: CreateOrderInput) => call({ type: "order/create", input }),
    transitionOrder: (orderId: Id, action: OrderAction) =>
      call({ type: "order/transition", orderId, action }),
    completeSale: (input: CompleteSaleInput) => call({ type: "pos/complete", input }),
    adjustStock: (input: AdjustStockInput) => call({ type: "inventory/adjust", input }),
    placePurchaseOrder: (input: PlacePOInput) => call({ type: "po/place", input }),
    receivePurchaseOrder: (poId: Id) => call({ type: "po/receive", poId }),
    changePlan: (plan: Plan) => call({ type: "plan/change", plan }),
    // blood
    createBloodRequest: (input: CreateRequestInput) => call({ type: "blood/create", input }),
    cancelBloodRequest: (requestId: Id, by: "patient" | "facility" = "patient") =>
      call({ type: "blood/cancel", requestId, by }),
    expandRadius: (requestId: Id, radiusKm: number) => call({ type: "blood/expand", requestId, radiusKm }),
    verifyBloodRequest: (requestId: Id) => call({ type: "blood/verify", requestId }),
    rejectBloodRequest: (requestId: Id, reason: string) => call({ type: "blood/reject", requestId, reason }),
    scheduleDonor: (responseId: Id, appointmentAt: number) =>
      call({ type: "blood/schedule", responseId, appointmentAt }),
    deferDonor: (responseId: Id) => call({ type: "blood/defer", responseId }),
    confirmDonation: (responseId: Id) => call({ type: "blood/confirm", responseId }),
    respondToRequest: (requestId: Id, donorId: Id, answer: "accept" | "decline") =>
      call({ type: "blood/respond", requestId, donorId, answer }),
    withdrawCommitment: (requestId: Id, donorId: Id) => call({ type: "blood/withdraw", requestId, donorId }),
    adjustBloodStock: (input: AdjustBloodInput) => call({ type: "blood/stock-adjust", input }),
  };
}

export type MockApi = ReturnType<typeof createMockApi>;
