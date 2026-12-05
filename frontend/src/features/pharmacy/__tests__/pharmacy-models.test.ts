import { describe, expect, it } from "vitest";
import { applyAction } from "@/domain/actions";
import type { DemoState } from "@/domain/types";
import { createSeed, MY_PHARMACY_ID } from "@/mock/seed";
import { batchHistory, filterRows, inventoryRows, summaryCounts } from "../inventory/inventory-model";
import { ageLabel, maskName, pickupSlot, deliveryEta, queue, tabCounts } from "../orders/orders-model";

const NOW = Date.UTC(2026, 11, 5, 5, 31); // 11:31 am +06
const seed = () => createSeed(NOW);
const row = (s: DemoState, batchNo: string) =>
  inventoryRows(s, MY_PHARMACY_ID, NOW).find((r) => r.batch.batchNo === batchNo)!;
const act = (s: DemoState, a: Parameters<typeof applyAction>[1]) => {
  const r = applyAction(s, a, { now: NOW });
  if (!r.ok) throw new Error(r.error.message);
  return r.state;
};
const placeParacetamol = (s: DemoState) =>
  act(s, {
    type: "order/create",
    input: {
      clientToken: "t1",
      pharmacyId: MY_PHARMACY_ID,
      variantId: "paracetamol-500",
      qty: 20,
      fulfilment: "courier",
      payment: "cod",
      address: { recipient: "Rahim A.", phone: "01X-XXXX-1234", line: "House 12" },
    },
  });

describe("P03 inventory model", () => {
  it("splits on hand / reserved / available per batch; expired batches are never available", () => {
    const s = seed();
    expect(row(s, "B-AML09")).toMatchObject({ onHand: 90, reserved: 30, available: 60 });
    expect(row(s, "B-CTZ18")).toMatchObject({ onHand: 12, reserved: 0, available: 0, status: "expired" });
    expect(row(s, "B-MTF40").status).toBe("low");
  });

  it("an online hold moves units from available to reserved; completing consumes them once", () => {
    let s = placeParacetamol(seed());
    expect(row(s, "B-2411")).toMatchObject({ onHand: 40, reserved: 20, available: 20 });
    s = act(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "accept" } });
    s = act(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "dispatch" } });
    s = act(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "complete" } });
    expect(row(s, "B-2411")).toMatchObject({ onHand: 20, reserved: 0, available: 20 });
    expect(batchHistory(s, NOW, row(s, "B-2411").batch.id)[0]).toMatchObject({ delta: -20, source: "order" });
  });

  it("filters by status / search and counts the summary chips", () => {
    const rows = inventoryRows(seed(), MY_PHARMACY_ID, NOW);
    const q = { q: "", status: "all" as const, category: "all", sort: "expiry" as const };
    expect(filterRows(rows, { ...q, status: "reserved" }).map((r) => r.batch.batchNo)).toEqual([
      "B-ORS77",
      "B-AML09",
      "B-OMP12",
    ]);
    expect(filterRows(rows, { ...q, q: "ctz" })).toHaveLength(2);
    const c = summaryCounts(rows, 214);
    expect(c.products).toBe(214);
    expect(c.expired).toBe(1);
  });
});

describe("P04 orders model", () => {
  it("counts tabs and adds completed orders to the seeded aggregate", () => {
    let s = placeParacetamol(seed());
    expect(tabCounts(s, MY_PHARMACY_ID)).toEqual({ open: 4, rx: 1, ready: 0, completed: 12, cancelled: 1 });
    s = act(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "accept" } });
    s = act(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "dispatch" } });
    expect(tabCounts(s, MY_PHARMACY_ID).ready).toBe(1);
    s = act(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "complete" } });
    expect(tabCounts(s, MY_PHARMACY_ID)).toMatchObject({ open: 3, completed: 13 });
    expect(queue(s, MY_PHARMACY_ID, { tab: "open", method: "all", q: "", now: NOW })[0].id).toBe(
      "ML-ORD-1042",
    );
  });

  it("pharmacy can cancel an accepted order with a reason, releasing the hold", () => {
    let s = placeParacetamol(seed());
    s = act(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "accept" } });
    s = act(s, {
      type: "order/transition",
      orderId: "ML-ORD-1042",
      action: { type: "reject", reason: "Stock count mismatch" },
    });
    expect(row(s, "B-2411")).toMatchObject({ reserved: 0, available: 40 });
  });

  it("formats age, masks names and computes mock courier windows", () => {
    expect(ageLabel(NOW - 21 * 60_000, NOW)).toBe("21m");
    expect(ageLabel(NOW - 65 * 60_000, NOW)).toBe("1h 05m");
    expect(ageLabel(NOW - 3 * 3_600_000, NOW)).toBe("3h");
    expect(maskName("Rahim A.")).toBe("R*** A***");
    const at = (h: number, m: number) => Date.UTC(2026, 11, 5, h - 6, m);
    expect(pickupSlot(at(11, 38))).toEqual([at(12, 0), at(12, 30)]);
    expect(deliveryEta(at(12, 5))).toEqual([at(13, 30), at(14, 30)]);
  });
});
