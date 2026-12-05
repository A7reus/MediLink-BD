import { describe, expect, it } from "vitest";
import { applyAction, tick } from "../actions";
import {
  eligibleDonors,
  institutionQueue,
  matchStage,
  progress,
  requestBucket,
  requestsForDonor,
  donorZones,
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
const req = (s: DemoState) => s.requests.find((r) => r.id === "REQ-2413")!;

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
    expect(requestsForDonor(s, ME_DONOR_ID).map((r) => r.id)).not.toContain("REQ-2413");
    // simulated volunteers do not respond to unverified requests
    const later = tick(s, ctx(60_000));
    expect(later.responses.filter((x) => x.requestId === "REQ-2413")).toHaveLength(0);
  });

  it("verification broadcasts to opted-in, available, same-group donors within radius (~6 in 4 zones)", () => {
    const s = must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2413" }, ctx(4 * 60_000)));
    expect(req(s).notified).toBe(6);
    expect(
      eligibleDonors(s, req(s))
        .map((d) => d.id)
        .sort(),
    ).toEqual(["D01", "D02", "D03", "D05", "D06", "D07"]);
    expect(donorZones(s, req(s))).toEqual({ north: 2, east: 3, south: 1, west: 0 });
    expect(matchStage(s, req(s), NOW + 5 * 60_000)).toBe("searching");
    expect(requestsForDonor(s, ME_DONOR_ID).map((r) => r.id)).toContain("REQ-2413");
  });

  it("full two-unit flow: acceptances are commitments, confirmations are units, recognition once", () => {
    let s = must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2413" }, ctx(4 * 60_000)));
    s = tick(s, ctx(4 * 60_000 + 9_000)); // D01 (simulated) accepts after 8 s
    expect(progress(s, "REQ-2413")).toMatchObject({ committed: 1, confirmed: 0 });
    expect(matchStage(s, req(s), NOW)).toBe("accepted");
    s = must(
      applyAction(
        s,
        { type: "blood/respond", requestId: "REQ-2413", donorId: ME_DONOR_ID, answer: "accept" },
        ctx(50 * 60_000),
      ),
    );
    expect(
      applyAction(
        s,
        { type: "blood/respond", requestId: "REQ-2413", donorId: ME_DONOR_ID, answer: "accept" },
        ctx(),
      ).ok,
    ).toBe(false);
    const d01 = s.responses.find((x) => x.donorId === "D01" && x.requestId === "REQ-2413")!;
    const me = s.responses.find((x) => x.donorId === ME_DONOR_ID && x.requestId === "REQ-2413")!;
    s = must(
      applyAction(
        s,
        { type: "blood/schedule", responseId: me.id, appointmentAt: NOW + 2 * 3_600_000 },
        ctx(),
      ),
    );
    s = must(applyAction(s, { type: "blood/confirm", responseId: d01.id }, ctx(92 * 60_000)));
    expect(progress(s, "REQ-2413").confirmed).toBe(1);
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
      applyAction(submit(undefined, { units: 1 }), { type: "blood/verify", requestId: "REQ-2413" }, ctx()),
    );
    s = must(
      applyAction(
        s,
        { type: "blood/respond", requestId: "REQ-2413", donorId: ME_DONOR_ID, answer: "accept" },
        ctx(),
      ),
    );
    // second volunteer can't commit when units are covered
    expect(
      applyAction(
        s,
        { type: "blood/respond", requestId: "REQ-2413", donorId: "D06", answer: "accept" },
        ctx(),
      ).ok,
    ).toBe(false);
    const me = s.responses.find((x) => x.donorId === ME_DONOR_ID)!;
    s = must(applyAction(s, { type: "blood/confirm", responseId: me.id }, ctx()));
    expect(req(s).status).toBe("fulfilled");
  });

  it("withdrawal reopens matching without penalty; decline hides the request", () => {
    let s = must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2413" }, ctx()));
    s = must(
      applyAction(
        s,
        { type: "blood/respond", requestId: "REQ-2413", donorId: ME_DONOR_ID, answer: "accept" },
        ctx(),
      ),
    );
    s = must(applyAction(s, { type: "blood/withdraw", requestId: "REQ-2413", donorId: ME_DONOR_ID }, ctx()));
    expect(progress(s, "REQ-2413").committed).toBe(0);
    expect(requestsForDonor(s, ME_DONOR_ID)).toHaveLength(0);
    let t = must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2413" }, ctx()));
    t = must(
      applyAction(
        t,
        { type: "blood/respond", requestId: "REQ-2413", donorId: ME_DONOR_ID, answer: "decline" },
        ctx(),
      ),
    );
    expect(requestsForDonor(t, ME_DONOR_ID)).toHaveLength(0);
  });

  it("facility rejection, patient cancellation and expiry stop matching", () => {
    const rej = must(
      applyAction(
        submit(),
        {
          type: "blood/reject",
          requestId: "REQ-2413",
          reason: "No patient with this request is admitted here.",
        },
        ctx(),
      ),
    );
    expect(matchStage(rej, req(rej), NOW)).toBe("rejected");
    expect(applyAction(rej, { type: "blood/verify", requestId: "REQ-2413" }, ctx()).ok).toBe(false);

    let c = must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2413" }, ctx()));
    c = must(
      applyAction(
        c,
        { type: "blood/respond", requestId: "REQ-2413", donorId: ME_DONOR_ID, answer: "accept" },
        ctx(),
      ),
    );
    c = must(applyAction(c, { type: "blood/cancel", requestId: "REQ-2413", by: "patient" }, ctx()));
    expect(req(c).status).toBe("cancelled");
    expect(c.responses.find((x) => x.donorId === ME_DONOR_ID)!.status).toBe("released");
    expect(
      applyAction(
        c,
        { type: "blood/respond", requestId: "REQ-2413", donorId: "D06", answer: "accept" },
        ctx(),
      ).ok,
    ).toBe(false);

    const e = tick(must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2413" }, ctx())), {
      now: DEFAULT_NEEDED_BY(NOW) + 1,
    });
    expect(req(e).status).toBe("expired");
  });

  it("no-match state after 45 min without acceptances; expanding the radius re-broadcasts", () => {
    let s = must(applyAction(submit(), { type: "blood/verify", requestId: "REQ-2413" }, ctx()));
    // Remove simulated acceptors to model a quiet area
    s = {
      ...s,
      donors: s.donors.map((d) => (d.sim ? { ...d, sim: { response: "none" as const, afterMs: 0 } } : d)),
    };
    s = tick(s, ctx(46 * 60_000));
    expect(matchStage(s, req(s), NOW + 46 * 60_000)).toBe("no_match");
    s = must(applyAction(s, { type: "blood/expand", requestId: "REQ-2413", radiusKm: 10 }, ctx(46 * 60_000)));
    expect(req(s).notified).toBe(7);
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
  it("seeds REQ-2412 pending verification and gives the patient's next request a fresh id", () => {
    const seed = createSeed(NOW);
    const r = seed.requests.find((x) => x.id === "REQ-2412")!;
    expect(r).toMatchObject({
      status: "pending_verification",
      group: "B+",
      units: 2,
      mine: false,
      notified: 0,
    });
    expect(r.requester).toBe("R*** A***");
    expect(req(submit(seed)).mine).toBe(true);
    expect(requestsForDonor(seed, ME_DONOR_ID).map((x) => x.id)).not.toContain("REQ-2412");
  });

  it("orders the facility queue by urgency then required-by time, closed last", () => {
    const ids = institutionQueue(createSeed(NOW), MY_INSTITUTION_ID).map((r) => r.id);
    expect(ids.slice(0, 6)).toEqual(["REQ-2412", "REQ-2409", "REQ-2405", "REQ-2398", "REQ-2391", "REQ-2388"]);
    const seed = createSeed(NOW);
    const buckets = institutionQueue(seed, MY_INSTITUTION_ID).map(requestBucket);
    expect(buckets.filter((b) => b === "verification")).toHaveLength(1);
    expect(buckets.filter((b) => b === "coordinating")).toHaveLength(3);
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
    let s = must(applyAction(createSeed(NOW), { type: "blood/verify", requestId: "REQ-2412" }, ctx()));
    expect(req2412(s)).toMatchObject({ status: "searching", notified: 6 });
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
