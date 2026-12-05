import { describe, expect, it } from "vitest";
import { applyAction } from "../actions";
import type { Result } from "../core";
import {
  type CreateOrderInput,
  myOrders,
  orderBucket,
  reinstateTarget,
  UNDO_WINDOW_MS,
} from "../medicine/orders";
import { stockLevel } from "../medicine/stock";
import type { DemoState } from "../types";
import { createSeed } from "@/mock/seed";

// F06 — checkout (U05) and orders (U06) rules on top of the order lifecycle.
const NOW = Date.UTC(2026, 11, 5, 5, 31); // 11:31 am Dhaka
const ctx = { now: NOW };
const RS = "ph-riverside";
const PARA = "paracetamol-500";
const ID = "ML-ORD-1042";

function must(r: Result): DemoState {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.state;
}
const input = (over: Partial<CreateOrderInput> = {}): CreateOrderInput => ({
  clientToken: "tok-1",
  pharmacyId: RS,
  variantId: PARA,
  qty: 20,
  fulfilment: "courier",
  payment: "cod",
  address: { recipient: "Rahim A.", phone: "01X-XXXX-1234", line: "House 12", area: "Savar, Dhaka" },
  expectedUnitPrice: 200,
  ...over,
});
const create = (s: DemoState, over: Partial<CreateOrderInput> = {}, now = NOW) =>
  applyAction(s, { type: "order/create", input: input(over) }, { now });
const transition = (s: DemoState, action: Parameters<typeof applyAction>[1], now = NOW) =>
  applyAction(s, action, { now });
const available = (s: DemoState) => stockLevel(s, RS, PARA, NOW).available;

describe("checkout", () => {
  it("stores the client token and address area on the order", () => {
    const s = must(create(createSeed(NOW)));
    expect(s.orders[0]).toMatchObject({
      id: ID,
      clientToken: "tok-1",
      address: { area: "Savar, Dhaka" },
      status: "reserved",
    });
  });

  it("a repeated submit is a no-op that points at the existing order", () => {
    const s = must(create(createSeed(NOW)));
    const again = create(s);
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.error).toMatchObject({ code: "duplicate", details: { orderId: ID } });
    expect(available(s)).toBe(20);
  });

  it("rejects a changed price and reports the new one", () => {
    const r = create(createSeed(NOW), { expectedUnitPrice: 150 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatchObject({ code: "validation", details: { unitPrice: 200 } });
  });

  it("courier needs recipient, phone and address line", () => {
    for (const address of [
      { recipient: "", phone: "01X", line: "House 12" },
      { recipient: "Rahim", phone: " ", line: "House 12" },
      { recipient: "Rahim", phone: "01X", line: "" },
    ]) {
      const r = create(createSeed(NOW), { address });
      expect(r.ok).toBe(false);
    }
  });

  it("pickup sets the hold expiry from the pharmacy's hold hours", () => {
    const s = must(create(createSeed(NOW), { fulfilment: "pickup", address: undefined }));
    expect(s.orders[0].holdExpiresAt).toBe(NOW + 2 * 3_600_000);
  });

  it("Rx items go to pending prescription review with the sample file name", () => {
    const s = must(
      create(createSeed(NOW), {
        variantId: "amlodipine-5",
        qty: 30,
        expectedUnitPrice: 800,
        prescription: "prescription-demo.jpg",
      }),
    );
    expect(s.orders[0]).toMatchObject({
      status: "rx_review",
      rx: { required: true, status: "pending", document: "prescription-demo.jpg" },
    });
  });
});

describe("orders list", () => {
  it("lists only the patient's orders, newest first, in Active / Completed / Cancelled", () => {
    const s = must(create(createSeed(NOW)));
    const mine = myOrders(s);
    expect(mine.map((o) => o.id)).toEqual([ID, "ML-ORD-0987", "ML-ORD-0941", "ML-ORD-0874"]);
    expect(mine.map(orderBucket)).toEqual(["active", "completed", "completed", "completed"]);
    expect(mine.find((o) => o.id === "ML-ORD-0941")).toMatchObject({ pharmacyId: "ph-central" });
  });

  it("rejected and expired orders count as cancelled", () => {
    let s = must(create(createSeed(NOW)));
    s = must(
      transition(s, { type: "order/transition", orderId: ID, action: { type: "reject", reason: "x" } }),
    );
    expect(orderBucket(s.orders[0])).toBe("cancelled");
  });
});

describe("undo cancel (reinstate)", () => {
  const cancelled = () => {
    const s = must(create(createSeed(NOW)));
    return must(transition(s, { type: "order/transition", orderId: ID, action: { type: "cancel" } }));
  };

  it("restores the previous status and holds the stock again, once", () => {
    let s = cancelled();
    expect(available(s)).toBe(40);
    expect(reinstateTarget(s.orders[0], NOW + 1000)).toBe("reserved");
    s = must(
      transition(s, { type: "order/transition", orderId: ID, action: { type: "reinstate" } }, NOW + 1000),
    );
    expect(s.orders[0].status).toBe("reserved");
    expect(available(s)).toBe(20);
    expect(
      transition(s, { type: "order/transition", orderId: ID, action: { type: "reinstate" } }, NOW + 2000).ok,
    ).toBe(false);
    // Cancelling again releases the new hold exactly once.
    s = must(
      transition(s, { type: "order/transition", orderId: ID, action: { type: "cancel" } }, NOW + 3000),
    );
    expect(available(s)).toBe(40);
    expect(s.reservations.filter((r) => r.orderId === ID && r.status === "active")).toHaveLength(0);
  });

  it("expires after the undo window", () => {
    const s = cancelled();
    const later = NOW + UNDO_WINDOW_MS + 1;
    expect(reinstateTarget(s.orders[0], later)).toBeNull();
    expect(
      transition(s, { type: "order/transition", orderId: ID, action: { type: "reinstate" } }, later).ok,
    ).toBe(false);
  });

  it("fails when the stock was sold in the meantime", () => {
    let s = cancelled();
    s = {
      ...s,
      batches: s.batches.map((b) => (b.pharmacyId === RS && b.variantId === PARA ? { ...b, onHand: 5 } : b)),
    };
    const r = transition(s, { type: "order/transition", orderId: ID, action: { type: "reinstate" } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("insufficient_stock");
  });

  it("is not offered for pharmacy rejections", () => {
    let s = must(create(createSeed(NOW)));
    s = must(
      transition(s, { type: "order/transition", orderId: ID, action: { type: "reject", reason: "x" } }),
    );
    expect(reinstateTarget(s.orders[0], NOW)).toBeNull();
  });
});
