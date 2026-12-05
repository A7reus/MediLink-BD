import { describe, expect, it } from "vitest";
import { applyAction } from "../actions";
import type { Result } from "../core";
import { pharmacyListings, pharmacyResult, resultsOverview } from "../medicine/search";
import type { DemoState } from "../types";
import { createSeed } from "@/mock/seed";

const NOW = Date.UTC(2026, 11, 5, 5, 30);
const PARA = "paracetamol-500";
const must = (r: Result): DemoState => {
  if (!r.ok) throw new Error(r.error.message);
  return r.state;
};

describe("U03 results overview", () => {
  it("20 km: radius expanded from 5 km because only Riverside has all 20 (20:436)", () => {
    const o = resultsOverview(createSeed(NOW), { variantId: PARA, qty: 20, radiusKm: 20 }, NOW);
    expect(o.results.map((r) => [r.pharmacy.name, r.level, r.available])).toEqual([
      ["Riverside Pharmacy", "full", 40],
      ["Greenfield Pharmacy", "partial", 8],
      ["Central Care Pharmacy", "stale", 0],
    ]);
    expect(o.fullCount).toBe(1);
    expect(o.expandedFrom).toBe(5);
    expect(o.suggestedRadius).toBeNull();
    expect(o.bestPartial?.pharmacy.name).toBe("Greenfield Pharmacy");
  });

  it("5 km: no full match, Greenfield has 8, 20 km suggested (20:607)", () => {
    const o = resultsOverview(createSeed(NOW), { variantId: PARA, qty: 20, radiusKm: 5 }, NOW);
    expect(o.results.map((r) => r.pharmacy.name)).toEqual(["Greenfield Pharmacy", "Central Care Pharmacy"]);
    expect(o.fullCount).toBe(0);
    expect(o.expandedFrom).toBeNull();
    expect(o.suggestedRadius).toBe(20);
    expect(o.bestPartial?.available).toBe(8);
  });

  it("is not 'expanded' when the base radius already had a full match", () => {
    const o = resultsOverview(createSeed(NOW), { variantId: PARA, qty: 5, radiusKm: 20 }, NOW);
    expect(o.expandedFrom).toBeNull();
    expect(o.fullCount).toBe(2);
  });

  it("filters and sorts without changing the explanation", () => {
    const o = resultsOverview(
      createSeed(NOW),
      { variantId: PARA, qty: 20, radiusKm: 20, filters: { delivery: true }, sort: "distance" },
      NOW,
    );
    expect(o.results.map((r) => r.pharmacy.name)).toEqual(["Riverside Pharmacy"]);
    expect(o.all).toHaveLength(3);
    expect(o.expandedFrom).toBe(5);
  });

  it("recomputes from shared stock after a POS sale at Riverside", () => {
    const s = must(
      applyAction(
        createSeed(NOW),
        {
          type: "pos/complete",
          input: {
            clientToken: "t-sale-1",
            pharmacyId: "ph-riverside",
            lines: [{ variantId: PARA, qty: 25 }],
            discountPct: 0,
            payment: "cash",
            cashReceived: 10_000,
            rxChecked: false,
          },
        },
        { now: NOW + 60_000 },
      ),
    );
    const o = resultsOverview(s, { variantId: PARA, qty: 20, radiusKm: 20 }, NOW + 120_000);
    const rs = o.results.find((r) => r.pharmacy.id === "ph-riverside")!;
    expect(rs.available).toBe(15);
    expect(rs.level).toBe("partial");
    expect(rs.updatedMinutesAgo).toBe(1);
    expect(o.fullCount).toBe(0);
    expect(o.suggestedRadius).toBeNull();
  });
});

describe("U04 pharmacy listings", () => {
  it("lists live availability, OTC first, Rx next, out of stock last", () => {
    const rows = pharmacyListings(createSeed(NOW), "ph-riverside", NOW);
    expect(rows.map((r) => [r.variant.id, r.available])).toEqual([
      ["paracetamol-500", 40],
      ["ors-sachet", 120],
      ["cetirizine-10", 60],
      ["omeprazole-20", 31], // ML-ORD-1041 holds 14
      ["amlodipine-5", 60],
      ["metformin-500", 6],
      ["insulin-glargine", 4],
      ["losartan-50", 120],
      ["montelukast-10", 28],
      ["salbutamol-100", 0],
    ]);
  });

  it("returns one pharmacy's result regardless of radius, or null when unknown", () => {
    const s = createSeed(NOW);
    expect(pharmacyResult(s, "ph-greenfield", PARA, 20, NOW)).toMatchObject({
      level: "partial",
      available: 8,
    });
    expect(pharmacyResult(s, "ph-riverside", "insulin-glargine", 1, NOW)).toMatchObject({
      courierEligible: false,
      fulfilment: ["pickup"],
    });
    expect(pharmacyResult(s, "nope", PARA, 1, NOW)).toBeNull();
    expect(pharmacyResult(s, "ph-hemayetpur", PARA, 1, NOW)).toBeNull();
  });
});
