import type { CreateOrderInput } from "../medicine/orders";
import { describe, expect, it } from "vitest";
import { applyAction, tick } from "../actions";
import { formatBDT, type Result, taka } from "../core";
import { canTransition } from "../medicine/orders";
import { findStock, searchMedicines, suggestRadius } from "../medicine/search";
import { batchStatus, stockLevel } from "../medicine/stock";
import type { DemoState } from "../types";
import { createSeed } from "@/mock/seed";

const NOW = Date.UTC(2026, 11, 5, 5, 30); // 5 Dec 2026, 11:30 am Dhaka
const ctx = { now: NOW };
const RS = "ph-riverside";
const PARA = "paracetamol-500";

function must(r: Result): DemoState {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.state;
}
const seed = () => createSeed(NOW);
const level = (s: DemoState, p = RS, v = PARA) => stockLevel(s, p, v, NOW);

function order(s: DemoState, over: Partial<CreateOrderInput> = {}) {
  return must(
    applyAction(
      s,
      {
        type: "order/create",
        input: {
          clientToken: "t1",
          pharmacyId: RS,
          variantId: PARA,
          qty: 20,
          fulfilment: "courier",
          payment: "cod",
          address: { recipient: "Rahim A.", phone: "01X", line: "House 12" },
          ...over,
        },
      },
      ctx,
    ),
  );
}

describe("money", () => {
  it("formats BDT like Figma", () => {
    expect(formatBDT(taka(6420))).toBe("৳6,420");
    expect(formatBDT(taka(179640))).toBe("৳1,79,640");
    expect(formatBDT(taka(1.5))).toBe("৳1.50");
    expect(formatBDT(-taka(0))).toBe("৳0");
  });
});

describe("medicine search", () => {
  const s = seed();
  it("corrects spelling to the same medicine, never a substitute", () => {
    const r = searchMedicines(s.variants, "paracitamol 500");
    expect(r.correctedTo).toBe("paracetamol");
    expect(r.matches[0].variant.id).toBe(PARA);
    expect(r.matches.every((m) => m.variant.generic === "Paracetamol")).toBe(true);
  });
  it("returns no match with a spelling suggestion for nonsense", () => {
    const r = searchMedicines(s.variants, "paraxyz");
    expect(r.matches).toHaveLength(0);
    expect(r.didYouMean).toBe("Paracetamol");
  });
  it("finds by generic and alias", () => {
    expect(searchMedicines(s.variants, "ORS").matches[0].variant.id).toBe("ors-sachet");
    expect(searchMedicines(s.variants, "cetrizine").matches[0].variant.id).toBe("cetirizine-10");
  });
});

describe("pharmacy results (PRD acceptance)", () => {
  it("20 tablets within 20 km: full, partial, out-of-stock and stale listings, nearest full first", () => {
    const r = findStock(seed(), { variantId: PARA, qty: 20, radiusKm: 20 }, NOW);
    expect(r.map((x) => [x.pharmacy.id, x.level, x.available])).toEqual([
      ["ph-riverside", "full", 40],
      ["ph-kalampur", "full", 60],
      ["ph-greenfield", "partial", 8],
      ["ph-prantik", "partial", 5],
      ["ph-nabinagar", "partial", 6],
      ["ph-zirabo", "partial", 15],
      ["ph-hemayetpur-square", "partial", 12],
      ["ph-aminbazar", "partial", 10],
      ["ph-genda", "none", 0],
      ["ph-central", "stale", 0],
    ]);
  });
  it("5 km has no full match and suggests 20 km", () => {
    const q = { variantId: PARA, qty: 20, radiusKm: 5 };
    const r = findStock(seed(), q, NOW);
    expect(r).toHaveLength(5);
    expect(r.some((x) => x.level === "full")).toBe(false);
    expect(suggestRadius(seed(), q, NOW)).toBe(20);
  });
  it("full-quantity filter hides partial matches", () => {
    const r = findStock(seed(), { variantId: PARA, qty: 20, radiusKm: 20, filters: { fullOnly: true } }, NOW);
    expect(r.map((x) => x.pharmacy.id)).toEqual(["ph-riverside", "ph-kalampur"]);
  });
  it("excludes expired batches from availability", () => {
    const s = seed();
    const cet = stockLevel(s, RS, "cetirizine-10", NOW);
    expect(cet.onHand).toBe(72);
    expect(cet.available).toBe(60);
    const expired = s.batches.find((b) => b.batchNo === "B-CTZ18")!;
    expect(batchStatus(s, expired, NOW)).toBe("expired");
  });
});

describe("order lifecycle", () => {
  it("checkout creates exactly one hold; repeat submit is rejected", () => {
    let s = order(seed());
    expect(s.orders[0].id).toBe("ML-ORD-1042");
    expect(level(s)).toMatchObject({ onHand: 40, reserved: 20, available: 20 });
    const again = applyAction(
      s,
      {
        type: "order/create",
        input: {
          clientToken: "t1",
          pharmacyId: RS,
          variantId: PARA,
          qty: 20,
          fulfilment: "pickup",
          payment: "cod",
        },
      },
      ctx,
    );
    expect(again.ok).toBe(false);
    s = again.ok ? again.state : s;
    expect(s.reservations.filter((r) => r.status === "active" && r.variantId === PARA)).toHaveLength(1);
  });

  it("revalidates stock at checkout (stock changed)", () => {
    const r = applyAction(
      seed(),
      {
        type: "order/create",
        input: {
          clientToken: "x",
          pharmacyId: "ph-greenfield",
          variantId: PARA,
          qty: 20,
          fulfilment: "pickup",
          payment: "cod",
        },
      },
      ctx,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatchObject({ code: "insufficient_stock", details: { available: 8 } });
  });

  it("accept does not deduct; complete consumes once; cancel after complete is refused", () => {
    let s = order(seed());
    s = must(
      applyAction(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "accept" } }, ctx),
    );
    expect(level(s)).toMatchObject({ onHand: 40, reserved: 20 });
    s = must(
      applyAction(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "dispatch" } }, ctx),
    );
    expect(s.orders[0].courierRef).toBe("SF-DEMO-88213");
    s = must(
      applyAction(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "complete" } }, ctx),
    );
    expect(level(s)).toMatchObject({ onHand: 20, reserved: 0, available: 20 });
    expect(
      applyAction(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "complete" } }, ctx)
        .ok,
    ).toBe(false);
    expect(
      applyAction(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "cancel" } }, ctx)
        .ok,
    ).toBe(false);
  });

  it("cancel releases the hold exactly once", () => {
    let s = order(seed());
    s = must(
      applyAction(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "cancel" } }, ctx),
    );
    expect(level(s)).toMatchObject({ onHand: 40, reserved: 0, available: 40 });
    expect(
      applyAction(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "cancel" } }, ctx)
        .ok,
    ).toBe(false);
  });

  it("dispatched orders can't be cancelled by the patient", () => {
    let s = order(seed());
    s = must(
      applyAction(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "accept" } }, ctx),
    );
    s = must(
      applyAction(s, { type: "order/transition", orderId: "ML-ORD-1042", action: { type: "dispatch" } }, ctx),
    );
    expect(canTransition(s.orders[0], "cancel")).toBe(false);
  });

  it("Rx orders wait for pharmacist review; rejection releases the hold", () => {
    const s0 = seed();
    const noRx = applyAction(
      s0,
      {
        type: "order/create",
        input: {
          clientToken: "rx",
          pharmacyId: RS,
          variantId: "amlodipine-5",
          qty: 10,
          fulfilment: "pickup",
          payment: "cod",
        },
      },
      ctx,
    );
    expect(noRx.ok).toBe(false);
    let s = must(
      applyAction(
        s0,
        {
          type: "order/create",
          input: {
            clientToken: "rx",
            pharmacyId: RS,
            variantId: "amlodipine-5",
            qty: 10,
            fulfilment: "pickup",
            payment: "cod",
            prescription: "sample.pdf",
          },
        },
        ctx,
      ),
    );
    const id = s.orders[0].id;
    expect(s.orders[0].status).toBe("rx_review");
    expect(
      applyAction(s, { type: "order/transition", orderId: id, action: { type: "accept" } }, ctx).ok,
    ).toBe(false);
    expect(applyAction(s, { type: "order/transition", orderId: id, action: { type: "ready" } }, ctx).ok).toBe(
      false,
    );
    const before = level(s, RS, "amlodipine-5").reserved;
    s = must(
      applyAction(
        s,
        {
          type: "order/transition",
          orderId: id,
          action: { type: "reject_rx", reason: "Prescription is not legible." },
        },
        ctx,
      ),
    );
    expect(s.orders[0]).toMatchObject({ status: "rejected", reason: "Prescription is not legible." });
    expect(level(s, RS, "amlodipine-5").reserved).toBe(before - 10);
  });

  it("cold-chain items are pickup-only", () => {
    const r = applyAction(
      seed(),
      {
        type: "order/create",
        input: {
          clientToken: "c",
          pharmacyId: RS,
          variantId: "insulin-glargine",
          qty: 1,
          fulfilment: "courier",
          payment: "cod",
          prescription: "s.pdf",
          address: { recipient: "a", phone: "b", line: "c" },
        },
      },
      ctx,
    );
    expect(r.ok).toBe(false);
  });

  it("pickup holds expire and release stock", () => {
    let s = order(seed(), { fulfilment: "pickup", address: undefined });
    s = tick(s, { now: NOW + 3 * 3_600_000 });
    expect(s.orders[0].status).toBe("expired");
    expect(stockLevel(s, RS, PARA, NOW).reserved).toBe(0);
  });

  it("rejects non-positive or fractional quantities", () => {
    for (const qty of [0, -3, 2.5])
      expect(
        applyAction(
          seed(),
          {
            type: "order/create",
            input: {
              clientToken: `q${qty}`,
              pharmacyId: RS,
              variantId: PARA,
              qty,
              fulfilment: "pickup",
              payment: "cod",
            },
          },
          ctx,
        ).ok,
      ).toBe(false);
  });
});

describe("POS, inventory and procurement", () => {
  const sale = (s: DemoState, qty: number, token = "s1") =>
    applyAction(
      s,
      {
        type: "pos/complete",
        input: {
          clientToken: token,
          pharmacyId: RS,
          lines: [{ variantId: PARA, qty }],
          discountPct: 0,
          payment: "cash",
          cashReceived: taka(100),
          rxChecked: false,
        },
      },
      ctx,
    );

  it("counter sale can't touch reserved stock; deducts once (handoff story 40→20 reserved→POS 10)", () => {
    let s = order(seed());
    expect(sale(s, 21).ok).toBe(false);
    s = must(sale(s, 10));
    expect(s.sales[0].id).toBe("INV-DEMO-0391");
    expect(level(s)).toMatchObject({ onHand: 30, reserved: 20, available: 10 });
    expect(sale(s, 10).ok).toBe(false); // same token = duplicate
    // patient search sees the reduced availability
    expect(
      findStock(s, { variantId: PARA, qty: 20, radiusKm: 20 }, NOW).find((r) => r.pharmacy.id === RS)!
        .available,
    ).toBe(10);
  });

  it("Rx items need the pharmacist check at the counter; out of stock can't be sold", () => {
    const s = seed();
    expect(
      applyAction(
        s,
        {
          type: "pos/complete",
          input: {
            clientToken: "a",
            pharmacyId: RS,
            lines: [{ variantId: "metformin-500", qty: 2 }],
            discountPct: 0,
            payment: "wallet",
            rxChecked: false,
          },
        },
        ctx,
      ).ok,
    ).toBe(false);
    expect(
      applyAction(
        s,
        {
          type: "pos/complete",
          input: {
            clientToken: "b",
            pharmacyId: RS,
            lines: [{ variantId: "salbutamol-100", qty: 1 }],
            discountPct: 0,
            payment: "wallet",
            rxChecked: true,
          },
        },
        ctx,
      ).ok,
    ).toBe(false);
    expect(
      applyAction(
        s,
        {
          type: "pos/complete",
          input: {
            clientToken: "c",
            pharmacyId: RS,
            lines: [{ variantId: "metformin-500", qty: 2 }],
            discountPct: 0,
            payment: "wallet",
            rxChecked: true,
          },
        },
        ctx,
      ).ok,
    ).toBe(true);
  });

  it("inventory adjustment cannot go negative or below reserved", () => {
    const s = order(seed());
    const batchId = s.batches.find((b) => b.batchNo === "B-2411")!.id;
    expect(
      applyAction(s, { type: "inventory/adjust", input: { batchId, newOnHand: -1, reason: "Count" } }, ctx)
        .ok,
    ).toBe(false);
    expect(
      applyAction(s, { type: "inventory/adjust", input: { batchId, newOnHand: 15, reason: "Damaged" } }, ctx)
        .ok,
    ).toBe(false);
    const ok = must(
      applyAction(
        s,
        { type: "inventory/adjust", input: { batchId, newOnHand: 52, reason: "Stock count correction" } },
        ctx,
      ),
    );
    expect(level(ok)).toMatchObject({ onHand: 52, available: 32 });
    expect(ok.adjustments.at(-1)).toMatchObject({ delta: 12, reason: "Stock count correction" });
  });

  it("purchase order is received exactly once and raises patient availability", () => {
    let s = must(
      applyAction(
        seed(),
        {
          type: "po/place",
          input: {
            clientToken: "po",
            pharmacyId: RS,
            distributorId: "dist-meridian",
            lines: [
              { catalogItemId: "dist-meridian:paracetamol-500", packs: 2 },
              { catalogItemId: "dist-meridian:metformin-500", packs: 2 },
            ],
          },
        },
        ctx,
      ),
    );
    expect(s.purchaseOrders[0]).toMatchObject({
      id: "PO-DEMO-0418",
      subtotal: taka(940),
      deliveryFee: 0,
      total: taka(940),
      status: "placed",
    });
    s = must(applyAction(s, { type: "po/receive", poId: "PO-DEMO-0418" }, ctx));
    expect(level(s).onHand).toBe(240);
    expect(applyAction(s, { type: "po/receive", poId: "PO-DEMO-0418" }, ctx).ok).toBe(false);
    expect(level(s).onHand).toBe(240);
  });

  it("enforces distributor minimums", () => {
    const r = applyAction(
      seed(),
      {
        type: "po/place",
        input: {
          clientToken: "m",
          pharmacyId: RS,
          distributorId: "dist-meridian",
          lines: [{ catalogItemId: "dist-meridian:paracetamol-500", packs: 1 }],
        },
      },
      ctx,
    );
    expect(r.ok).toBe(false);
  });

  it("plan switches between Free and Pro", () => {
    const s = must(applyAction(seed(), { type: "plan/change", plan: "pro" }, ctx));
    expect(s.account.plan).toBe("pro");
    expect(applyAction(s, { type: "plan/change", plan: "pro" }, ctx).ok).toBe(false);
  });
});
