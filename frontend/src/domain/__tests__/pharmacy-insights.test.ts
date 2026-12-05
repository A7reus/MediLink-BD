import { describe, expect, it } from "vitest";
import { applyAction } from "../actions";
import type { Result } from "../core";
import {
  analyticsSummary,
  attentionRows,
  orderQueue,
  salesToday,
  seededDailySales,
  stockRows,
} from "../medicine/pharmacy-insights";
import type { DemoState } from "../types";
import { createSeed } from "@/mock/seed";

const NOW = Date.UTC(2026, 11, 5, 5, 30);
const RS = "ph-riverside";
const must = (r: Result): DemoState => {
  if (!r.ok) throw new Error(r.error.message);
  return r.state;
};

describe("pharmacy insights", () => {
  it("stock rows exclude expired batches and flag low / out of stock", () => {
    const rows = stockRows(createSeed(NOW), RS, NOW);
    const cet = rows.find((r) => r.variant.id === "cetirizine-10")!;
    expect(cet.batch?.batchNo).toBe("B-CTZ31"); // expired B-CTZ18 never shown as the sellable batch
    expect(cet.level.sellableOnHand).toBe(60);
    expect(rows.find((r) => r.variant.id === "metformin-500")!.low).toBe(true);
    expect(rows.find((r) => r.variant.id === "salbutamol-100")!.out).toBe(true);
  });

  it("attention lists low, near-expiry, expired and out-of-stock rows", () => {
    const kinds = attentionRows(createSeed(NOW), RS, NOW).map((r) => `${r.variant.id}:${r.issue.kind}`);
    expect(kinds).toContain("metformin-500:below_reorder");
    expect(kinds).toContain("cetirizine-10:near_expiry");
    expect(kinds).toContain("cetirizine-10:expired");
    expect(kinds).toContain("salbutamol-100:out");
  });

  it("today's sales add live POS sales to the seeded baseline exactly once", () => {
    const s0 = createSeed(NOW);
    const before = salesToday(s0, RS, NOW);
    const input = {
      clientToken: "sale-1",
      pharmacyId: RS,
      lines: [{ variantId: "paracetamol-500", qty: 10 }],
      discountPct: 0,
      payment: "cash" as const,
      cashReceived: 10_000,
      rxChecked: false,
    };
    const s1 = must(applyAction(s0, { type: "pos/complete", input }, { now: NOW }));
    expect(applyAction(s1, { type: "pos/complete", input }, { now: NOW }).ok).toBe(false);
    const after = salesToday(s1, RS, NOW);
    expect(after.count).toBe(before.count + 1);
    expect(after.total - before.total).toBe(2_000);
    expect(analyticsSummary(s1, RS, NOW, 30).daily.at(-1)).toBe(after.total);
  });

  it("receiving a PO makes salbutamol available and drops it from attention", () => {
    let s = createSeed(NOW);
    s = must(
      applyAction(
        s,
        {
          type: "po/place",
          input: {
            clientToken: "po-1",
            pharmacyId: RS,
            distributorId: "dist-meridian",
            lines: [{ catalogItemId: "dist-meridian:salbutamol-100", packs: 1 }],
          },
        },
        { now: NOW },
      ),
    );
    s = must(applyAction(s, { type: "po/receive", poId: s.purchaseOrders[0].id }, { now: NOW }));
    const sal = stockRows(s, RS, NOW).find((r) => r.variant.id === "salbutamol-100")!;
    expect(sal.level.available).toBe(6);
    expect(attentionRows(s, RS, NOW).some((r) => r.variant.id === "salbutamol-100")).toBe(false);
  });

  it("order queue and seeded history are deterministic", () => {
    const q = orderQueue(createSeed(NOW), RS);
    expect(q.open.every((o) => o.pharmacyId === RS)).toBe(true);
    expect(seededDailySales(NOW, 6)).toEqual(seededDailySales(NOW, 6));
    expect(seededDailySales(NOW, 6)).toHaveLength(6);
  });
});
