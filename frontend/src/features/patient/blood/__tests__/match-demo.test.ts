import { describe, expect, it } from "vitest";
import { applyAction } from "@/domain/actions";
import { donorAreaClusters, eligibleDonors, progress } from "@/domain/blood/blood";
import type { Result } from "@/domain/core";
import type { DemoState } from "@/domain/types";
import { createSeed, DEFAULT_NEEDED_BY, MY_INSTITUTION_ID } from "@/mock/seed";
import {
  eligibleByRadius,
  latestCommitment,
  nextConfirmable,
  nextDemoVolunteer,
  zoneRadiusM,
} from "../match-demo";

const NOW = Date.UTC(2026, 11, 5, 12, 8);
const ctx = (dt = 0) => ({ now: NOW + dt });
const must = (r: Result): DemoState => {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.state;
};
const ID = "REQ-2412";
const req = (s: DemoState) => s.requests.find((r) => r.id === ID)!;

function submitted() {
  return must(
    applyAction(
      createSeed(NOW),
      {
        type: "blood/create",
        input: {
          clientToken: "u5",
          group: "B+",
          component: "red_cells",
          units: 2,
          institutionId: MY_INSTITUTION_ID,
          neededBy: DEFAULT_NEEDED_BY(NOW),
          urgency: "urgent",
          radiusKm: 5,
          contact: "facility",
          notes: "",
          consent: true,
        },
      },
      ctx(),
    ),
  );
}
const verified = () => must(applyAction(submitted(), { type: "blood/verify", requestId: ID }, ctx(1)));

describe("U5 match demo helpers", () => {
  it("counts eligible volunteers per radius stop, growing with the radius", () => {
    const s = submitted();
    const stops = eligibleByRadius(s, req(s));
    expect(stops.map((x) => x.km)).toEqual([2, 5, 10, 20]);
    for (let i = 1; i < stops.length; i++) expect(stops[i].count).toBeGreaterThanOrEqual(stops[i - 1].count);
    expect(stops[1].count).toBe(eligibleDonors(s, req(s)).length);
    // Zone aggregates add up to the same eligible count.
    expect(donorAreaClusters(s, req(s)).reduce((n, z) => n + z.count, 0)).toBe(stops[1].count);
  });

  it("broadcasts nothing before verification", () => {
    const s = submitted();
    expect(nextDemoVolunteer(s, req(s))).toBeNull();
    expect(latestCommitment(s, req(s))).toBeNull();
    expect(nextConfirmable(s, req(s))).toBeNull();
  });

  it("picks a deterministic next volunteer, never the user's own donor profile, and no duplicates", () => {
    let s = verified();
    const first = nextDemoVolunteer(s, req(s))!;
    expect(first).not.toBeNull();
    expect(first.isMe).toBe(false);
    expect(nextDemoVolunteer(verified(), req(verified()))!.id).toBe(first.id);
    s = must(
      applyAction(s, { type: "blood/respond", requestId: ID, donorId: first.id, answer: "accept" }, ctx(2)),
    );
    const second = nextDemoVolunteer(s, req(s));
    expect(second?.id).not.toBe(first.id);
    // Accepting the same volunteer twice is rejected by the domain.
    const dup = applyAction(
      s,
      { type: "blood/respond", requestId: ID, donorId: first.id, answer: "accept" },
      ctx(3),
    );
    expect(dup.ok).toBe(false);
  });

  it("withdraw and confirm target the right commitment; acceptance is never a confirmed unit", () => {
    let s = verified();
    const a = nextDemoVolunteer(s, req(s))!;
    s = must(
      applyAction(s, { type: "blood/respond", requestId: ID, donorId: a.id, answer: "accept" }, ctx(2)),
    );
    const b = nextDemoVolunteer(s, req(s))!;
    s = must(
      applyAction(s, { type: "blood/respond", requestId: ID, donorId: b.id, answer: "accept" }, ctx(3)),
    );
    expect(progress(s, ID)).toMatchObject({ committed: 2, confirmed: 0 });
    expect(req(s).status).toBe("searching");
    // Units are covered by commitments: no further volunteer is asked.
    expect(nextDemoVolunteer(s, req(s))).toBeNull();
    expect(latestCommitment(s, req(s))!.donorId).toBe(b.id);
    expect(nextConfirmable(s, req(s))!.donorId).toBe(a.id);

    s = must(applyAction(s, { type: "blood/withdraw", requestId: ID, donorId: b.id }, ctx(4)));
    expect(progress(s, ID).committed).toBe(1);
    // The withdrawn volunteer is not picked again.
    expect(nextDemoVolunteer(s, req(s))?.id).not.toBe(b.id);

    s = must(applyAction(s, { type: "blood/confirm", responseId: nextConfirmable(s, req(s))!.id }, ctx(5)));
    expect(progress(s, ID).confirmed).toBe(1);
    expect(req(s).status).toBe("searching");
  });

  it("sizes zones coarsely, growing with count and radius", () => {
    expect(zoneRadiusM(1, 5)).toBeGreaterThanOrEqual(600);
    expect(zoneRadiusM(3, 5)).toBeGreaterThan(zoneRadiusM(1, 5));
    expect(zoneRadiusM(1, 20)).toBeGreaterThan(zoneRadiusM(1, 2));
  });
});
