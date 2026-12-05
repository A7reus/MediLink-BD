import { describe, expect, it } from "vitest";
import { applyAction, MAX_RECENT_SEARCHES } from "../actions";
import { areaShort } from "../areas";
import type { Result } from "../core";
import { nearbyPharmacies, searchMedicines, stockPreview, stockShortcuts } from "../medicine/search";
import type { DemoState } from "../types";
import { createSeed } from "@/mock/seed";

const NOW = Date.UTC(2026, 11, 5, 5, 30);
const ctx = { now: NOW };
const must = (r: Result): DemoState => {
  if (!r.ok) throw new Error(r.error.message);
  return r.state;
};

describe("U01 home data", () => {
  it("lists the three closest pharmacies with live sync ages (Figma 18:271)", () => {
    const s = createSeed(NOW);
    const rows = nearbyPharmacies(s, NOW);
    expect(rows.map((r) => [r.pharmacy.name, r.syncMinutes, r.stale])).toEqual([
      ["Greenfield Pharmacy", 2, false],
      ["Prantik Gate Pharmacy", 4, false],
      ["Campus Corner Medicine", 26 * 60, true],
    ]);
    // Time passes → the label ages.
    expect(nearbyPharmacies(s, NOW + 10 * 60_000)[0].syncMinutes).toBe(12);
  });

  it("resets a pharmacy's sync age when its stock changes", () => {
    const s = must(
      applyAction(
        createSeed(NOW),
        {
          type: "inventory/adjust",
          input: { batchId: "ph-greenfield:ors-sachet:G-ORS12", newOnHand: 47, reason: "Damaged" },
        },
        { now: NOW + 30 * 60_000 },
      ),
    );
    expect(nearbyPharmacies(s, NOW + 31 * 60_000)[0].syncMinutes).toBe(1);
  });

  it("derives in-stock shortcuts from shared stock (20 / 16 / 24 / 19 pharmacies)", () => {
    const s = createSeed(NOW);
    const rows = stockShortcuts(s, ["ors-sachet", "cetirizine-10", "amlodipine-5", "omeprazole-20"], NOW);
    expect(rows.map((r) => [r.variant.id, r.pharmacies, r.fromPrice])).toEqual([
      ["ors-sachet", 20, 600],
      ["cetirizine-10", 16, 300],
      ["amlodipine-5", 24, 800],
      ["omeprazole-20", 19, 700],
    ]);
  });

  it("short area names", () => {
    expect(areaShort("Savar, Dhaka")).toBe("Savar");
  });
});

describe("U02 search", () => {
  const s = createSeed(NOW);
  it("ranks the typed strength first but keeps every strength and form", () => {
    const r = searchMedicines(s.variants, "paracetamol 665");
    expect(r.matches.map((m) => m.variant.id)).toEqual([
      "paracetamol-665-er",
      "paracetamol-500",
      "paracetamol-syrup-120",
    ]);
  });

  it("matches brand aliases and Bangla names to the same generic", () => {
    expect(searchMedicines(s.variants, "napa").matches[0].variant.id).toBe("paracetamol-500");
    expect(searchMedicines(s.variants, "প্যারাসিটামল").matches[0].variant.id).toBe("paracetamol-500");
  });

  it("offers a spelling suggestion only when nothing matches (34:3445)", () => {
    const r = searchMedicines(s.variants, "paraxyz");
    expect(r.matches).toEqual([]);
    expect(r.didYouMean).toBe("Paracetamol");
  });

  it("previews availability like Figma 28:2808", () => {
    expect(stockPreview(s, { variantId: "paracetamol-500", qty: 20, radiusKm: 5 }, NOW)).toEqual({
      fullInRadius: 0,
      fullWithinMax: 2,
      partialInRadius: 3,
      maxRadiusKm: 20,
    });
  });
});

describe("recent searches", () => {
  it("keeps the newest first, de-duplicated, with what was searched", () => {
    let s = createSeed(NOW);
    s = must(
      applyAction(
        s,
        {
          type: "profile/recent-search",
          term: "Amlodipine 5 mg",
          detail: { variantId: "amlodipine-5", qty: 30, area: "Savar, Dhaka" },
        },
        ctx,
      ),
    );
    expect(s.profile.recentSearches[0]).toBe("Amlodipine 5 mg");
    expect(s.profile.recentSearches).toHaveLength(MAX_RECENT_SEARCHES);
    expect(s.profile.recentDetails?.["amlodipine 5 mg"]?.qty).toBe(30);
    // The dropped term loses its detail too.
    expect(s.profile.recentDetails?.["omeprazole 20 mg"]).toBeUndefined();
    s = must(applyAction(s, { type: "profile/recent-search", term: "ors SACHET" }, ctx));
    expect(s.profile.recentSearches.slice(0, 2)).toEqual(["ors SACHET", "Amlodipine 5 mg"]);
    expect(s.profile.recentDetails?.["ors sachet"]).toBeUndefined();
    s = must(applyAction(s, { type: "profile/clear-recent" }, ctx));
    expect(s.profile.recentSearches).toEqual([]);
  });

  it("removes one term and its detail, case-insensitively; unknown terms change nothing", () => {
    let s = createSeed(NOW);
    s = must(
      applyAction(
        s,
        {
          type: "profile/recent-search",
          term: "Amlodipine 5 mg",
          detail: { variantId: "amlodipine-5", qty: 30, area: "Savar, Dhaka" },
        },
        ctx,
      ),
    );
    const before = s.profile.recentSearches.length;
    s = must(applyAction(s, { type: "profile/remove-recent", term: "AMLODIPINE 5 MG" }, ctx));
    expect(s.profile.recentSearches).toHaveLength(before - 1);
    expect(s.profile.recentSearches).not.toContain("Amlodipine 5 mg");
    expect(s.profile.recentDetails?.["amlodipine 5 mg"]).toBeUndefined();
    const same = must(applyAction(s, { type: "profile/remove-recent", term: "nope" }, ctx));
    expect(same).toBe(s);
  });
});

describe("donor entry (U01)", () => {
  it("counts verified requests the demo donor can answer, live from the store", async () => {
    const { requestsForDonor } = await import("../blood/blood");
    let s = createSeed(NOW);
    const me = s.donors.find((d) => d.id === s.profile.donorId)!;
    expect([me.group, me.available, me.optedIn]).toEqual(["B+", true, true]);
    // Seed: one verified B+ request (REQ-2410, U09 28:6212) within 5 km.
    expect(requestsForDonor(s, me.id).map((r) => r.id)).toEqual(["REQ-2410"]);
    s = must(
      applyAction(
        s,
        {
          type: "blood/create",
          input: {
            clientToken: "home-test",
            group: "B+",
            component: "red_cells",
            units: 2,
            institutionId: "inst-savar",
            neededBy: NOW + 6 * 3_600_000,
            urgency: "urgent",
            radiusKm: 5,
            contact: "facility",
            consent: true,
          },
        },
        ctx,
      ),
    );
    const id = s.requests[0].id;
    expect(requestsForDonor(s, me.id).map((r) => r.id)).toEqual(["REQ-2410"]); // unverified requests are never shown
    s = must(applyAction(s, { type: "blood/verify", requestId: id }, ctx));
    expect(requestsForDonor(s, me.id).map((r) => r.id)).toEqual([id, "REQ-2410"]);
  });
});
