import { describe, expect, it } from "vitest";
import { applyAction, tick } from "../actions";
import {
  distanceBand,
  donorDashboard,
  donorZones,
  eligibleDonors,
  institutionQueue,
  matchStage,
  myRequests,
  nextRadius,
  progress,
  requestBucket,
  requestsForDonor,
  stockByGroup,
  stockFlag,
} from "../blood/blood";
import type { Result } from "../core";
import type { DemoState } from "../types";
import { createSeed, DEFAULT_NEEDED_BY, ME_DONOR_ID, MY_INSTITUTION_ID } from "@/mock/seed";

const NOW = Date.UTC(2026, 11, 5, 12, 8); // 6:08 pm Dhaka
const ctx = (dt = 0) => ({ now: NOW + dt });
const must = (r: Result): DemoState => {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.state;
};

function submit(s = createSeed(NOW), over: Record<string, unknown> = {}) {
  return must(
    applyAction(
      s,
      {
        type: "blood/create",
        input: {
          clientToken: "req",
          group: "B+",
          component: "red_cells",
          units: 2,
          institutionId: MY_INSTITUTION_ID,
          neededBy: DEFAULT_NEEDED_BY(NOW),
          urgency: "urgent",
          radiusKm: 5,
          contact: "facility",
          notes: "Ward 3 · ask at front desk",
          consent: true,
          ...over,
        },
      },
      ctx(),
    ),
  );
}
const req = (s: DemoState) => s.requests.find((r) => r.id === "REQ-2412")!;

describe("blood request contract", () => {
  it("validates required fields (U07 invalid form)", () => {
    const r = applyAction(
      createSeed(NOW),
      {
        type: "blood/create",
        input: {
          clientToken: "x",
          group: null,
          component: "red_cells",
          units: 0,
          institutionId: null,
          neededBy: DEFAULT_NEEDED_BY(NOW),
          urgency: "urgent",
          radiusKm: 5,
          contact: "facility",
          consent: true,
        },
      },
      ctx(),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.details?.fields).toEqual(["group", "institutionId", "units"]);
  });

  it("new request is pending and never visible to donors before verification", () => {
    const s = submit();
    expect(req(s).status).toBe("pending_verification");
    expect(matchStage(s, req(s), NOW)).toBe("pending");
    expect(requestsForDonor(s, ME_DONOR_ID).map((r) => r.id)).not.toContain("REQ-2412");
    // simulated volunteers do not respond to unverified requests
    const later = tick(s, ctx(60_000));
    expect(later.responses.filter((x) => x.requestId === "REQ-2412")).toHaveLength(0);
  });

  it("verification broadcasts to opted-in, available, same-group donors within radius (~8 in 4 zones)", () => {
    const s = must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2412" }, ctx(4 * 60_000)));
    expect(req(s).notified).toBe(8);
    // D09 unavailable, D17 donated 40 days ago, D18 opted out, D19+ outside 5 km of the facility.
    expect(
      eligibleDonors(s, req(s))
        .map((d) => d.id)
        .sort(),
    ).toEqual(["D01", "D02", "D03", "D05", "D06", "D07", "D15", "D16"]);
    expect(donorZones(s, req(s))).toEqual({ north: 2, east: 3, south: 2, west: 1 });
    expect(matchStage(s, req(s), NOW + 5 * 60_000)).toBe("searching");
    expect(requestsForDonor(s, ME_DONOR_ID).map((r) => r.id)).toContain("REQ-2412");
  });

  it("full two-unit flow: acceptances are commitments, confirmations are units, recognition once", () => {
    let s = must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2412" }, ctx(4 * 60_000)));
    s = tick(s, ctx(4 * 60_000 + 9_000)); // D01 (simulated) accepts after 8 s
    expect(progress(s, "REQ-2412")).toMatchObject({ committed: 1, confirmed: 0 });
    expect(matchStage(s, req(s), NOW)).toBe("accepted");
    s = must(
      applyAction(
        s,
        { type: "blood/respond", requestId: "REQ-2412", donorId: ME_DONOR_ID, answer: "accept" },
        ctx(50 * 60_000),
      ),
    );
    expect(
      applyAction(
        s,
        { type: "blood/respond", requestId: "REQ-2412", donorId: ME_DONOR_ID, answer: "accept" },
        ctx(),
      ).ok,
    ).toBe(false);
    const d01 = s.responses.find((x) => x.donorId === "D01" && x.requestId === "REQ-2412")!;
    const me = s.responses.find((x) => x.donorId === ME_DONOR_ID && x.requestId === "REQ-2412")!;
    s = must(
      applyAction(
        s,
        { type: "blood/schedule", responseId: me.id, appointmentAt: NOW + 2 * 3_600_000 },
        ctx(),
      ),
    );
    s = must(applyAction(s, { type: "blood/confirm", responseId: d01.id }, ctx(92 * 60_000)));
    expect(progress(s, "REQ-2412").confirmed).toBe(1);
    expect(matchStage(s, req(s), NOW)).toBe("partial");
    expect(applyAction(s, { type: "blood/confirm", responseId: d01.id }, ctx()).ok).toBe(false); // idempotent
    const pendingBefore = s.bloodStock.find((x) => x.group === "B+" && x.component === "red_cells")!;
    expect(pendingBefore.pendingScreening).toBe(2);
    expect(pendingBefore.available).toBe(4); // collected units are not transfusion-ready
    s = must(applyAction(s, { type: "blood/confirm", responseId: me.id }, ctx(130 * 60_000)));
    expect(req(s).status).toBe("fulfilled");
    expect(matchStage(s, req(s), NOW)).toBe("fulfilled");
    const meDonor = s.donors.find((d) => d.id === ME_DONOR_ID)!;
    expect(meDonor.recognition.points).toBe(180);
    expect(meDonor.history).toHaveLength(3);
    expect(applyAction(s, { type: "blood/confirm", responseId: me.id }, ctx()).ok).toBe(false);
    expect(s.donors.find((d) => d.id === ME_DONOR_ID)!.recognition.points).toBe(180);
  });

  it("confirmed units can never exceed requested units", () => {
    let s = must(
      applyAction(submit(undefined, { units: 1 }), { type: "blood/verify", requestId: "REQ-2412" }, ctx()),
    );
    s = must(
      applyAction(
        s,
        { type: "blood/respond", requestId: "REQ-2412", donorId: ME_DONOR_ID, answer: "accept" },
        ctx(),
      ),
    );
    // second volunteer can't commit when units are covered
    expect(
      applyAction(
        s,
        { type: "blood/respond", requestId: "REQ-2412", donorId: "D06", answer: "accept" },
        ctx(),
      ).ok,
    ).toBe(false);
    const me = s.responses.find((x) => x.donorId === ME_DONOR_ID)!;
    s = must(applyAction(s, { type: "blood/confirm", responseId: me.id }, ctx()));
    expect(req(s).status).toBe("fulfilled");
  });

  it("withdrawal reopens matching without penalty; decline hides the request", () => {
    let s = must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2412" }, ctx()));
    s = must(
      applyAction(
        s,
        { type: "blood/respond", requestId: "REQ-2412", donorId: ME_DONOR_ID, answer: "accept" },
        ctx(),
      ),
    );
    s = must(applyAction(s, { type: "blood/withdraw", requestId: "REQ-2412", donorId: ME_DONOR_ID }, ctx()));
    expect(progress(s, "REQ-2412").committed).toBe(0);
    expect(requestsForDonor(s, ME_DONOR_ID).map((r) => r.id)).toEqual(["REQ-2410"]);
    let t = must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2412" }, ctx()));
    t = must(
      applyAction(
        t,
        { type: "blood/respond", requestId: "REQ-2412", donorId: ME_DONOR_ID, answer: "decline" },
        ctx(),
      ),
    );
    expect(requestsForDonor(t, ME_DONOR_ID).map((r) => r.id)).toEqual(["REQ-2410"]);
  });

  it("facility rejection, patient cancellation and expiry stop matching", () => {
    const rej = must(
      applyAction(
        submit(),
        {
          type: "blood/reject",
          requestId: "REQ-2412",
          reason: "No patient with this request is admitted here.",
        },
        ctx(),
      ),
    );
    expect(matchStage(rej, req(rej), NOW)).toBe("rejected");
    expect(applyAction(rej, { type: "blood/verify", requestId: "REQ-2412" }, ctx()).ok).toBe(false);

    let c = must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2412" }, ctx()));
    c = must(
      applyAction(
        c,
        { type: "blood/respond", requestId: "REQ-2412", donorId: ME_DONOR_ID, answer: "accept" },
        ctx(),
      ),
    );
    c = must(applyAction(c, { type: "blood/cancel", requestId: "REQ-2412", by: "patient" }, ctx()));
    expect(req(c).status).toBe("cancelled");
    expect(c.responses.find((x) => x.donorId === ME_DONOR_ID)!.status).toBe("released");
    expect(
      applyAction(
        c,
        { type: "blood/respond", requestId: "REQ-2412", donorId: "D06", answer: "accept" },
        ctx(),
      ).ok,
    ).toBe(false);

    const e = tick(must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2412" }, ctx())), {
      now: DEFAULT_NEEDED_BY(NOW) + 1,
    });
    expect(req(e).status).toBe("expired");
  });

  it("no-match state after 45 min without acceptances; expanding the radius re-broadcasts", () => {
    let s = must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2412" }, ctx()));
    // Remove simulated acceptors to model a quiet area
    s = {
      ...s,
      donors: s.donors.map((d) => (d.sim ? { ...d, sim: { response: "none" as const, afterMs: 0 } } : d)),
    };
    s = tick(s, ctx(46 * 60_000));
    expect(matchStage(s, req(s), NOW + 46 * 60_000)).toBe("no_match");
    s = must(applyAction(s, { type: "blood/expand", requestId: "REQ-2412", radiusKm: 10 }, ctx(46 * 60_000)));
    // 10 km adds D08 (Dhamrai), D19 (Nabinagar), D20 (Hemayetpur) and D21 (Zirabo).
    expect(req(s).notified).toBe(12);
    expect(matchStage(s, req(s), NOW + 47 * 60_000)).toBe("searching");
  });

  it("blood stock adjustments validate and only approve pending units", () => {
    const s = createSeed(NOW);
    const id = s.bloodStock.find((x) => x.group === "B+" && x.component === "red_cells")!.id;
    expect(
      applyAction(
        s,
        { type: "blood/stock-adjust", input: { stockId: id, kind: "approve", units: 2, reason: "Screened" } },
        ctx(),
      ).ok,
    ).toBe(false);
    const ok = must(
      applyAction(
        s,
        {
          type: "blood/stock-adjust",
          input: { stockId: id, kind: "approve", units: 1, reason: "Screening passed" },
        },
        ctx(),
      ),
    );
    expect(ok.bloodStock.find((x) => x.id === id)).toMatchObject({ available: 5, pendingScreening: 0 });
    expect(
      applyAction(
        s,
        { type: "blood/stock-adjust", input: { stockId: id, kind: "remove", units: 3, reason: "Expired" } },
        ctx(),
      ).ok,
    ).toBe(false);
    expect(
      applyAction(
        s,
        {
          type: "blood/stock-adjust",
          input: { stockId: id, kind: "add", units: 1, reason: "", expiry: "2027-01-10" },
        },
        ctx(),
      ).ok,
    ).toBe(false);
  });
});

describe("institution views (I01–I03)", () => {
  it("a patient's new request appears in the facility queue as pending verification", () => {
    const s = submit();
    expect(req(s)).toMatchObject({ status: "pending_verification", mine: true, notified: 0 });
    expect(institutionQueue(s, MY_INSTITUTION_ID)[0].id).toBe("REQ-2412");
    expect(requestsForDonor(s, ME_DONOR_ID).map((x) => x.id)).not.toContain("REQ-2412");
  });

  it("orders the facility queue by urgency then required-by time, closed last", () => {
    const seed = submit();
    const ids = institutionQueue(seed, MY_INSTITUTION_ID).map((r) => r.id);
    // REQ-2410 is the verified B+ request seeded for donor mode (U09).
    expect(ids).toEqual(["REQ-2412", "REQ-2410", "REQ-2409", "REQ-2405", "REQ-2398", "REQ-2391", "REQ-2388"]);
    const buckets = institutionQueue(seed, MY_INSTITUTION_ID).map(requestBucket);
    expect(buckets.filter((b) => b === "verification")).toHaveLength(1);
    expect(buckets.filter((b) => b === "coordinating")).toHaveLength(4);
    expect(buckets.filter((b) => b === "closed")).toHaveLength(2);
  });

  it("flags stock lines as in I02 (unreserved ≤ 2 is low)", () => {
    const seed = createSeed(NOW);
    const flag = (id: string) =>
      stockFlag(seed.bloodStock.find((s) => s.id === `BS-${MY_INSTITUTION_ID}-${id}`)!);
    expect(flag("B+-red_cells")).toBe("low");
    expect(flag("B+-platelets")).toBe("expiring");
    expect(flag("O--red_cells")).toBe("low");
    expect(flag("A--red_cells")).toBe("ok");
    expect(flag("B--red_cells")).toBe("shortage");
    expect(flag("AB--red_cells")).toBe("none");
    const groups = stockByGroup(seed, MY_INSTITUTION_ID);
    expect(groups.find((g) => g.group === "O+")).toMatchObject({ available: 18, reserved: 3 });
  });

  it("verify → confirm both donations fulfils and moves units to pending screening once", () => {
    let s = must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2412" }, ctx()));
    expect(req2412(s)).toMatchObject({ status: "searching", notified: 8 });
    for (const d of ["D01", ME_DONOR_ID]) {
      s = must(
        applyAction(s, { type: "blood/respond", requestId: "REQ-2412", donorId: d, answer: "accept" }, ctx()),
      );
    }
    const pend = (x: DemoState) =>
      x.bloodStock.find((b) => b.id === `BS-${MY_INSTITUTION_ID}-B+-red_cells`)!.pendingScreening;
    const before = pend(s);
    for (const d of ["D01", ME_DONOR_ID]) {
      s = must(applyAction(s, { type: "blood/confirm", responseId: `RSP-REQ-2412-${d}` }, ctx()));
    }
    expect(req2412(s).status).toBe("fulfilled");
    expect(pend(s)).toBe(before + 2);
    const again = applyAction(s, { type: "blood/confirm", responseId: `RSP-REQ-2412-D01` }, ctx());
    expect(again.ok).toBe(false);
  });
});

const req2412 = (s: DemoState) => s.requests.find((r) => r.id === "REQ-2412")!;
describe("U07/U08 patient views", () => {
  it("lists only the patient's own requests, newest first", () => {
    expect(myRequests(createSeed(NOW))).toEqual([]);
    let s = submit();
    s = must(
      applyAction(
        s,
        {
          type: "blood/create",
          input: {
            clientToken: "req-2",
            group: "AB-",
            component: "plasma",
            units: 1,
            institutionId: MY_INSTITUTION_ID,
            neededBy: DEFAULT_NEEDED_BY(NOW),
            urgency: "planned",
            radiusKm: 10,
            contact: "app",
            consent: true,
          },
        },
        ctx(60_000),
      ),
    );
    expect(myRequests(s).map((r) => r.id)).toEqual(["REQ-2413", "REQ-2412"]);
  });

  it("offers the next wider radius stop and stops at 20 km", () => {
    expect(nextRadius(2)).toBe(5);
    expect(nextRadius(5)).toBe(10);
    expect(nextRadius(10)).toBe(20);
    expect(nextRadius(20)).toBeNull();
  });

  it("masks volunteer distance as a 2 km band", () => {
    expect(distanceBand(2.1)).toEqual({ from: 2, to: 4 });
    expect(distanceBand(3.6)).toEqual({ from: 2, to: 4 });
    expect(distanceBand(0.4)).toEqual({ from: 0, to: 2 });
    expect(distanceBand(8.5)).toEqual({ from: 8, to: 10 });
  });
});

describe("donor mode (U09)", () => {
  it("seeds one verified B+ request for me that simulated volunteers leave alone", () => {
    const seed = createSeed(NOW);
    const later = tick(seed, ctx(60_000));
    expect(later.responses.filter((x) => x.requestId === "REQ-2410")).toHaveLength(2);
    expect(progress(later, "REQ-2410")).toMatchObject({ committed: 0, declined: 2 });
    const view = donorDashboard(later, ME_DONOR_ID);
    expect(view.incoming.map((r) => r.id)).toEqual(["REQ-2410"]);
    expect(view.commitment).toBeNull();
    // D01 stays free for the patient's own B+ request (U08 flow).
    const own = must(applyAction(submit(later), { type: "blood/verify", requestId: "REQ-2412" }, ctx()));
    expect(eligibleDonors(own, req(own)).map((d) => d.id)).toContain("D01");
  });

  it("accept → scheduled → withdraw moves the request between incoming and commitment", () => {
    let s = must(
      applyAction(
        createSeed(NOW),
        { type: "blood/respond", requestId: "REQ-2410", donorId: ME_DONOR_ID, answer: "accept" },
        ctx(),
      ),
    );
    let view = donorDashboard(s, ME_DONOR_ID);
    expect(view.incoming).toHaveLength(0);
    expect(view.commitment?.request.id).toBe("REQ-2410");
    expect(view.commitment?.response.status).toBe("accepted");
    s = must(
      applyAction(
        s,
        { type: "blood/schedule", responseId: view.commitment!.response.id, appointmentAt: NOW + 7_200_000 },
        ctx(),
      ),
    );
    view = donorDashboard(s, ME_DONOR_ID);
    expect(view.commitment?.response).toMatchObject({ status: "scheduled", appointmentAt: NOW + 7_200_000 });
    s = must(applyAction(s, { type: "blood/withdraw", requestId: "REQ-2410", donorId: ME_DONOR_ID }, ctx()));
    view = donorDashboard(s, ME_DONOR_ID);
    expect(view.commitment).toBeNull();
    expect(view.incoming).toHaveLength(0); // withdrawn requests are not offered again
    expect(progress(s, "REQ-2410").committed).toBe(0);
    expect(s.donors.find((d) => d.id === ME_DONOR_ID)!.recognition.points).toBe(120); // no penalty
  });

  it("pausing availability hides incoming requests", () => {
    const s = must(
      applyAction(
        createSeed(NOW),
        { type: "donor/set", donorId: ME_DONOR_ID, patch: { available: false } },
        ctx(),
      ),
    );
    expect(donorDashboard(s, ME_DONOR_ID).incoming).toHaveLength(0);
  });
});
