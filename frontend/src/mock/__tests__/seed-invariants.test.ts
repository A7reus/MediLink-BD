import { describe, expect, it } from "vitest";
import { DONOR_AREAS } from "@/domain/areas";
import { donorAreaClusters, eligibleDonors, pastDonationInterval } from "@/domain/blood/blood";
import { aerialKm, DEMO_BOUNDS, DEMO_ORIGIN, haversineKm, inBounds } from "@/domain/geo";
import { resultsOverview } from "@/domain/medicine/search";
import { createSeed, ME_DONOR_ID, MY_INSTITUTION_ID, MY_PHARMACY_ID, SCHEMA_VERSION } from "../seed";

const NOW = Date.UTC(2026, 11, 5, 5, 30);
const s = createSeed(NOW);
const unique = (ids: string[]) => new Set(ids).size === ids.length;

describe("seed invariants (expanded geographic demo data)", () => {
  it("has the expected fixture sizes", () => {
    expect(SCHEMA_VERSION).toBe(2);
    expect(s.pharmacies).toHaveLength(30);
    expect(s.variants).toHaveLength(26);
    expect(s.institutions).toHaveLength(7);
    expect(s.donors).toHaveLength(50);
    expect(DONOR_AREAS).toHaveLength(16);
  });

  it("uses unique ids everywhere", () => {
    for (const list of [
      s.pharmacies,
      s.variants,
      s.institutions,
      s.donors,
      s.batches,
      s.requests,
      s.responses,
    ])
      expect(unique(list.map((x) => x.id))).toBe(true);
    expect(unique(DONOR_AREAS.map((a) => a.id))).toBe(true);
  });

  it("keeps every coordinate inside the Savar–Dhamrai box", () => {
    for (const g of [
      ...s.pharmacies.map((p) => p.geo),
      ...s.institutions.map((i) => i.geo),
      ...DONOR_AREAS.map((a) => a.geo),
    ])
      expect(inBounds(g, DEMO_BOUNDS)).toBe(true);
  });

  it("computes every pharmacy distance from its coordinates (not hard-coded)", () => {
    for (const p of s.pharmacies) expect(p.distanceKm).toBe(aerialKm(DEMO_ORIGIN, p.geo));
    expect(Math.max(...s.pharmacies.map((p) => p.distanceKm))).toBeLessThanOrEqual(20);
  });

  it("keeps the Figma scenario records", () => {
    const ids = s.pharmacies.map((p) => p.id);
    for (const id of [
      "ph-greenfield",
      "ph-central",
      "ph-riverside",
      "ph-hemayetpur",
      "ph-ashulia",
      "ph-dhamrai-model",
    ])
      expect(ids).toContain(id);
    expect(s.pharmacies.find((p) => p.id === "ph-greenfield")!.distanceKm).toBe(1);
    expect(s.pharmacies.find((p) => p.id === "ph-central")!.distanceKm).toBe(3);
    expect(Math.round(s.pharmacies.find((p) => p.id === MY_PHARMACY_ID)!.distanceKm)).toBe(12);
    expect(s.institutions[0].id).toBe(MY_INSTITUTION_ID);
    expect(s.donors.find((d) => d.id === ME_DONOR_ID)?.isMe).toBe(true);
    for (const id of ["REQ-2409", "REQ-2405", "REQ-2398", "REQ-2391", "REQ-2388", "REQ-2410"])
      expect(s.requests.some((r) => r.id === id)).toBe(true);
    for (let i = 1; i <= 14; i++)
      expect(s.donors.some((d) => d.id === `D${String(i).padStart(2, "0")}`)).toBe(true);
  });

  it("varies pharmacy hours, courier, verification and sync age", () => {
    expect(s.pharmacies.some((p) => !p.openNow)).toBe(true);
    expect(s.pharmacies.some((p) => !p.verified)).toBe(true);
    expect(s.pharmacies.filter((p) => p.courier?.available).length).toBeGreaterThanOrEqual(10);
    expect(s.pharmacies.filter((p) => p.syncAgeMinutes > 24 * 60).length).toBeGreaterThanOrEqual(2);
    expect(new Set(s.pharmacies.map((p) => p.closesAt)).size).toBeGreaterThan(5);
  });

  it("core searches include full, partial, out-of-stock, nearby and distant delivery options", () => {
    for (const variantId of ["paracetamol-500", "ors-sachet", "cetirizine-10", "omeprazole-20"]) {
      const { all } = resultsOverview(s, { variantId, qty: 20, radiusKm: 20 }, NOW);
      expect(all.some((r) => r.level === "full")).toBe(true);
      expect(all.some((r) => r.level === "partial")).toBe(true);
      expect(all.some((r) => r.level === "none" || r.level === "stale")).toBe(true);
      expect(all.some((r) => r.pharmacy.distanceKm <= 3)).toBe(true);
      expect(all.some((r) => r.pharmacy.distanceKm >= 10 && r.courierEligible && r.available > 0)).toBe(true);
    }
  });

  it("Paracetamol 500 × 20: Riverside stays the nearest full match; 5 km has none", () => {
    const wide = resultsOverview(s, { variantId: "paracetamol-500", qty: 20, radiusKm: 20 }, NOW);
    expect(wide.results[0].pharmacy.id).toBe(MY_PHARMACY_ID);
    const near = resultsOverview(s, { variantId: "paracetamol-500", qty: 20, radiusKm: 5 }, NOW);
    expect(near.fullCount).toBe(0);
    expect(near.suggestedRadius).toBe(20);
  });

  it("spreads donors over every group with a Bangladesh-like mix and coarse areas only", () => {
    const by = (g: string) => s.donors.filter((d) => d.group === g).length;
    expect(by("B+")).toBe(16);
    expect(by("O+")).toBe(14);
    expect(by("A+")).toBe(11);
    expect(by("AB+")).toBe(4);
    expect(by("A-") + by("B-") + by("O-") + by("AB-")).toBe(5);
    for (const d of s.donors) {
      expect(DONOR_AREAS.some((a) => a.id === d.areaId)).toBe(true);
      expect(d).not.toHaveProperty("geo");
    }
    expect(s.donors.some((d) => !d.optedIn)).toBe(true);
    expect(s.donors.some((d) => !d.available)).toBe(true);
    expect(s.donors.some((d) => !pastDonationInterval(d, NOW))).toBe(true);
  });

  it("counts matches from eligibility × distance to the request's facility", () => {
    const base = s.requests.find((r) => r.id === "REQ-2410")!;
    const counts = [2, 5, 10, 20].map((radiusKm) => eligibleDonors(s, { ...base, radiusKm }).length);
    expect(counts).toEqual([1, 8, 12, 12]);
    // The same B+ request at Dhamrai reaches a different set of volunteers.
    const dhamrai = { ...base, id: "REQ-X", institutionId: "inst-dhamrai", radiusKm: 5 };
    expect(eligibleDonors(s, dhamrai).map((d) => d.id)).toEqual(["D05", "D08", "D19"]);
    // Aggregates per area cell add up to the eligible count and never expose a donor.
    const clusters = donorAreaClusters(s, { ...base, radiusKm: 10 });
    expect(clusters.reduce((n, c) => n + c.count, 0)).toBe(12);
    expect(clusters.every((c) => Object.keys(c).sort().join() === "areaId,count,geo,km,name")).toBe(true);
    const savar = s.institutions[0].geo;
    for (const c of clusters) expect(c.km).toBeCloseTo(haversineKm(c.geo, savar), 0);
  });

  it("is deterministic for the same clock", () => {
    expect(JSON.stringify(createSeed(NOW))).toBe(JSON.stringify(createSeed(NOW)));
  });
});
