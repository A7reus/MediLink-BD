import { DONOR_AREAS, donorArea } from "../areas";
import { type Ctx, fail, isPositiveInt, ok, remember, type Result } from "../core";
import { aerialKm, type LatLng, quadrantOf } from "../geo";
import type {
  BloodComponent,
  BloodGroup,
  BloodRequest,
  BloodStock,
  DemoState,
  Donor,
  DonorResponse,
  DonorResponseStatus,
  Id,
  Urgency,
} from "../types";

export const BLOOD_GROUPS: BloodGroup[] = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];
export const RECOGNITION_POINTS_PER_DONATION = 60;
export const RADIUS_OPTIONS = [2, 5, 10, 20];

/** Responses that count as an active commitment by a volunteer. */
const COMMITTED: DonorResponseStatus[] = ["accepted", "scheduled"];
export const isOpen = (r: BloodRequest) => r.status === "pending_verification" || r.status === "searching";

const event = (r: BloodRequest, at: number, kind: string, text: string): BloodRequest => ({
  ...r,
  events: [...r.events, { at, kind, text }],
});

// ---------------------------------------------------------------- derived views

export function responsesFor(state: DemoState, requestId: Id) {
  return state.responses.filter((x) => x.requestId === requestId);
}

export function progress(state: DemoState, requestId: Id) {
  const rs = responsesFor(state, requestId);
  return {
    committed: rs.filter((x) => COMMITTED.includes(x.status)).length,
    accepted: rs.filter((x) => x.status !== "declined" && x.status !== "withdrawn" && x.status !== "released")
      .length,
    scheduled: rs.filter((x) => x.status === "scheduled").length,
    /** Facility-confirmed donations (collected, pending screening). Never includes plain acceptances. */
    confirmed: rs.filter((x) => x.status === "donated").length,
    declined: rs.filter((x) => x.status === "declined").length,
  };
}

/**
 * Demo donation interval: a volunteer whose declared last donation is more recent than this is
 * not notified yet. A simplified prototype rule, not clinical guidance — facilities screen donors.
 */
export const DONATION_INTERVAL_DAYS = 120;

const DAY_MS = 24 * 60 * 60_000;

/** Is the donor past the demo donation interval at `at` (epoch ms)? Unknown last donation → yes. */
export function pastDonationInterval(d: Pick<Donor, "lastDonation">, at: number): boolean {
  if (!d.lastDonation) return true;
  const last = Date.parse(`${d.lastDonation}T00:00:00Z`);
  if (Number.isNaN(last)) return true;
  return at - last >= DONATION_INTERVAL_DAYS * DAY_MS;
}

/** Geographic centre of a facility (null for unknown ids). */
export function facilityGeo(state: DemoState, institutionId: Id): LatLng | null {
  return state.institutions.find((i) => i.id === institutionId)?.geo ?? null;
}

/**
 * Approximate aerial distance (km, 0.1 precision) from the donor's coarse area cell to a
 * facility. Falls back to the seeded home-facility distance when geography is missing.
 */
export function donorDistanceKm(state: DemoState, d: Donor, institutionId: Id): number {
  const area = donorArea(d.areaId);
  const geo = facilityGeo(state, institutionId);
  return area && geo ? aerialKm(area.geo, geo) : d.distanceKm;
}

/**
 * Simplified demo eligibility filter: opted-in, available volunteers who declared the same
 * group, are past the demo donation interval, whose area cell is within the radius of the
 * request's facility, and who have no other active commitment.
 * Not a clinical compatibility engine — facilities screen every donor.
 */
export function eligibleDonors(
  state: DemoState,
  req: Pick<BloodRequest, "id" | "group" | "radiusKm"> & { institutionId?: Id },
): Donor[] {
  const institutionId = req.institutionId ?? state.requests.find((r) => r.id === req.id)?.institutionId;
  return state.donors.filter((d) => {
    if (!d.optedIn || !d.available || d.group !== req.group) return false;
    if (!pastDonationInterval(d, state.seededAt)) return false;
    const km = institutionId ? donorDistanceKm(state, d, institutionId) : d.distanceKm;
    if (km > req.radiusKm) return false;
    const busyElsewhere = state.responses.some(
      (x) =>
        x.donorId === d.id &&
        x.requestId !== req.id &&
        COMMITTED.includes(x.status) &&
        isOpen(state.requests.find((r) => r.id === x.requestId)!),
    );
    return !busyElsewhere;
  });
}

/** Approximate aggregate counts per compass zone around the facility — never individual positions. */
export function donorZones(state: DemoState, req: BloodRequest) {
  const zones: Record<Donor["zone"], number> = { north: 0, east: 0, south: 0, west: 0 };
  const geo = facilityGeo(state, req.institutionId);
  for (const d of eligibleDonors(state, req)) {
    const area = donorArea(d.areaId);
    zones[area && geo ? quadrantOf(geo, area.geo) : d.zone]++;
  }
  return zones;
}

export interface DonorAreaCluster {
  areaId: Id;
  name: string;
  /** Centre of the coarse cell (a locality centre, never a donor's home). */
  geo: LatLng;
  /** Aerial distance from the facility to the cell centre, km. */
  km: number;
  /** Eligible volunteers in the cell for this request. */
  count: number;
}

/**
 * Eligible volunteers aggregated per coarse area cell (for maps): only cells with at least one
 * eligible donor, nearest first. Individual donors are never exposed.
 */
export function donorAreaClusters(state: DemoState, req: BloodRequest): DonorAreaCluster[] {
  const counts = new Map<Id, number>();
  for (const d of eligibleDonors(state, req)) counts.set(d.areaId, (counts.get(d.areaId) ?? 0) + 1);
  const geo = facilityGeo(state, req.institutionId);
  return DONOR_AREAS.filter((a) => counts.has(a.id))
    .map((a) => ({
      areaId: a.id,
      name: a.name,
      geo: a.geo,
      km: geo ? aerialKm(a.geo, geo) : 0,
      count: counts.get(a.id)!,
    }))
    .sort((a, b) => a.km - b.km);
}

/** Display stage for U08 (patient matching screen). */
export type MatchStage =
  | "pending"
  | "searching"
  | "no_match"
  | "accepted"
  | "partial"
  | "fulfilled"
  | "cancelled"
  | "expired"
  | "rejected";

export const NO_MATCH_AFTER_MS = 45 * 60_000;

export function matchStage(state: DemoState, r: BloodRequest, now: number): MatchStage {
  if (r.status === "pending_verification") return "pending";
  if (r.status === "rejected") return "rejected";
  if (r.status === "cancelled") return "cancelled";
  if (r.status === "expired") return "expired";
  if (r.status === "fulfilled") return "fulfilled";
  const p = progress(state, r.id);
  if (p.confirmed > 0) return "partial";
  if (p.committed > 0) return "accepted";
  if (r.notified === 0 || (r.verifiedAt && now - r.verifiedAt > NO_MATCH_AFTER_MS)) return "no_match";
  return "searching";
}

/** Verified, active requests visible to a donor in U09. Unverified requests are never shown. */
export function requestsForDonor(state: DemoState, donorId: Id) {
  const d = state.donors.find((x) => x.id === donorId);
  if (!d || !d.optedIn) return [];
  return state.requests.filter((r) => {
    if (r.status !== "searching") return false;
    const mine = state.responses.find((x) => x.requestId === r.id && x.donorId === donorId);
    if (mine && (mine.status === "declined" || mine.status === "withdrawn")) return false;
    if (mine) return true;
    if (!d.available) return false;
    return (
      eligibleDonors(state, r).some((x) => x.id === donorId) &&
      progress(state, r.id).committed + progress(state, r.id).confirmed < r.units
    );
  });
}

/**
 * U09 donor dashboard view: verified requests still awaiting my answer, and my active
 * commitment (accepted or scheduled on an open request), if any.
 */
export function donorDashboard(state: DemoState, donorId: Id) {
  const visible = requestsForDonor(state, donorId);
  const incoming = visible.filter(
    (r) => !state.responses.some((x) => x.requestId === r.id && x.donorId === donorId),
  );
  let commitment: { request: BloodRequest; response: DonorResponse } | null = null;
  for (const response of state.responses) {
    if (response.donorId !== donorId || !COMMITTED.includes(response.status)) continue;
    const request = state.requests.find((r) => r.id === response.requestId);
    if (request && isOpen(request)) {
      commitment = { request, response };
      break;
    }
  }
  return { incoming: commitment ? [] : incoming, commitment };
}

// ---------------------------------------------------------------- patient actions

export interface CreateRequestInput {
  clientToken: string;
  group: BloodGroup | null;
  component: BloodComponent;
  units: number;
  institutionId: Id | null;
  neededBy: number;
  urgency: Urgency;
  radiusKm: number;
  contact: "facility" | "app";
  notes?: string;
  consent: boolean;
}

export type RequestFieldError = "group" | "units" | "institutionId" | "consent" | "neededBy";

export function validateRequest(
  input: Omit<CreateRequestInput, "clientToken">,
  now: number,
): RequestFieldError[] {
  const errs: RequestFieldError[] = [];
  if (!input.group) errs.push("group");
  if (!input.institutionId) errs.push("institutionId");
  if (!isPositiveInt(input.units) || input.units > 10) errs.push("units");
  if (!(input.neededBy > now)) errs.push("neededBy");
  if (!input.consent) errs.push("consent");
  return errs;
}

/** Creates a request in Pending verification. Nothing is broadcast until a facility verifies it. */
export function createBloodRequest(state: DemoState, input: CreateRequestInput, ctx: Ctx): Result {
  if (state.applied.includes(input.clientToken))
    return fail("duplicate", "This request was already submitted.");
  const errs = validateRequest(input, ctx.now);
  if (errs.length)
    return fail("validation", `Fix ${errs.length} field${errs.length > 1 ? "s" : ""} to continue.`, {
      fields: errs,
    });
  const inst = state.institutions.find((i) => i.id === input.institutionId);
  if (!inst?.verified)
    return fail("validation", "Choose an authorized facility.", { fields: ["institutionId"] });
  const id = `REQ-${state.counters.request}`;
  const req: BloodRequest = {
    id,
    mine: true,
    requester: "R*** A***",
    relation: "Family member",
    group: input.group!,
    component: input.component,
    units: input.units,
    institutionId: inst.id,
    ward: input.notes?.trim() || undefined,
    neededBy: input.neededBy,
    urgency: input.urgency,
    radiusKm: input.radiusKm,
    contact: input.contact,
    notes: input.notes?.trim() || undefined,
    status: "pending_verification",
    createdAt: ctx.now,
    notified: 0,
    events: [{ at: ctx.now, kind: "submitted", text: "Request submitted" }],
  };
  return ok(
    remember(
      {
        ...state,
        counters: { ...state.counters, request: state.counters.request + 1 },
        requests: [req, ...state.requests],
      },
      input.clientToken,
    ),
  );
}

export function cancelBloodRequest(
  state: DemoState,
  requestId: Id,
  by: "patient" | "facility",
  ctx: Ctx,
): Result {
  const r = state.requests.find((x) => x.id === requestId);
  if (!r) return fail("not_found", "Request not found.");
  if (!isOpen(r)) return fail("invalid_transition", "This request is already closed.");
  const text =
    by === "patient" ? "Cancelled by you · broadcast stopped" : "Closed by facility · broadcast stopped";
  return ok(closeRequest(state, r, "cancelled", ctx.now, text));
}

export function expireBloodRequest(state: DemoState, requestId: Id, ctx: Ctx): Result {
  const r = state.requests.find((x) => x.id === requestId);
  if (!r) return fail("not_found", "Request not found.");
  if (!isOpen(r)) return fail("invalid_transition", "This request is already closed.");
  return ok(
    closeRequest(state, r, "expired", ctx.now, "Expired after the needed-by time · broadcast stopped"),
  );
}

function closeRequest(
  state: DemoState,
  r: BloodRequest,
  status: "cancelled" | "expired" | "fulfilled",
  now: number,
  text: string,
): DemoState {
  // Volunteers with open commitments are released (told the request is closed).
  const responses = state.responses.map((x) =>
    x.requestId === r.id && COMMITTED.includes(x.status)
      ? { ...x, status: "released" as const, updatedAt: now }
      : x,
  );
  const updated = event({ ...r, status, closedAt: now }, now, status, text);
  return { ...state, responses, requests: state.requests.map((x) => (x.id === r.id ? updated : x)) };
}

export function expandRadius(state: DemoState, requestId: Id, radiusKm: number, ctx: Ctx): Result {
  const r = state.requests.find((x) => x.id === requestId);
  if (!r) return fail("not_found", "Request not found.");
  if (!isOpen(r)) return fail("invalid_transition", "This request is already closed.");
  if (!RADIUS_OPTIONS.includes(radiusKm) || radiusKm <= r.radiusKm)
    return fail("validation", "Choose a wider radius.");
  let updated: BloodRequest = { ...r, radiusKm };
  if (r.status === "searching") {
    const notified = eligibleDonors(state, updated).length;
    updated = event(
      { ...updated, notified, verifiedAt: ctx.now },
      ctx.now,
      "expanded",
      `Search widened to ${radiusKm} km`,
    );
  }
  return ok({ ...state, requests: state.requests.map((x) => (x.id === r.id ? updated : x)) });
}

// ---------------------------------------------------------------- institution actions

export function verifyBloodRequest(state: DemoState, requestId: Id, ctx: Ctx, staff = "N. Akter"): Result {
  const r = state.requests.find((x) => x.id === requestId);
  if (!r) return fail("not_found", "Request not found.");
  if (r.status !== "pending_verification")
    return fail("invalid_transition", "Only pending requests can be verified.");
  const notified = eligibleDonors(state, r).length;
  const updated = event(
    { ...r, status: "searching", verifiedAt: ctx.now, verifiedBy: staff, notified },
    ctx.now,
    "verified",
    `Verified by ${staff} · broadcast to ~${notified} donors`,
  );
  return ok({ ...state, requests: state.requests.map((x) => (x.id === r.id ? updated : x)) });
}

export function rejectBloodRequest(state: DemoState, requestId: Id, reason: string, ctx: Ctx): Result {
  const r = state.requests.find((x) => x.id === requestId);
  if (!r) return fail("not_found", "Request not found.");
  if (r.status !== "pending_verification")
    return fail("invalid_transition", "Only pending requests can be rejected.");
  if (!reason.trim()) return fail("validation", "Add a reason for the requester.");
  const updated = event(
    { ...r, status: "rejected", reason: reason.trim(), closedAt: ctx.now },
    ctx.now,
    "rejected",
    "Rejected by facility",
  );
  return ok({ ...state, requests: state.requests.map((x) => (x.id === r.id ? updated : x)) });
}

export function scheduleDonor(state: DemoState, responseId: Id, appointmentAt: number, ctx: Ctx): Result {
  const resp = state.responses.find((x) => x.id === responseId);
  if (!resp) return fail("not_found", "Volunteer response not found.");
  if (resp.status !== "accepted")
    return fail("invalid_transition", "Only accepted volunteers can be scheduled.");
  const r = state.requests.find((x) => x.id === resp.requestId)!;
  if (!isOpen(r)) return fail("invalid_transition", "This request is closed.");
  return ok({
    ...state,
    responses: state.responses.map((x) =>
      x.id === resp.id ? { ...x, status: "scheduled" as const, appointmentAt, updatedAt: ctx.now } : x,
    ),
    requests: state.requests.map((x) =>
      x.id === r.id ? event(x, ctx.now, "scheduled", `#${resp.donorId} appointment set`) : x,
    ),
  });
}

/** Screening outcome where the donor can't donate. Does not fulfil a unit; matching reopens. */
export function deferDonor(state: DemoState, responseId: Id, ctx: Ctx): Result {
  const resp = state.responses.find((x) => x.id === responseId);
  if (!resp) return fail("not_found", "Volunteer response not found.");
  if (!COMMITTED.includes(resp.status))
    return fail("invalid_transition", "Only accepted or scheduled volunteers can be deferred.");
  return ok({
    ...state,
    responses: state.responses.map((x) =>
      x.id === resp.id ? { ...x, status: "deferred" as const, updatedAt: ctx.now } : x,
    ),
    requests: state.requests.map((x) =>
      x.id === resp.requestId ? event(x, ctx.now, "deferred", `#${resp.donorId} deferred at screening`) : x,
    ),
  });
}

/**
 * Facility confirms one collected donation. Idempotent per response; never exceeds
 * requested units; adds the unit as *pending screening* (not transfusion-ready);
 * credits recognition exactly once; fulfils the request when all units are confirmed.
 */
export function confirmDonation(state: DemoState, responseId: Id, ctx: Ctx): Result {
  const resp = state.responses.find((x) => x.id === responseId);
  if (!resp) return fail("not_found", "Volunteer response not found.");
  if (resp.status === "donated") return fail("duplicate", "This donation is already confirmed.");
  if (!COMMITTED.includes(resp.status))
    return fail("invalid_transition", "Only accepted or scheduled volunteers can donate.");
  const r = state.requests.find((x) => x.id === resp.requestId)!;
  if (r.status !== "searching") return fail("invalid_transition", "This request is not active.");
  const p = progress(state, r.id);
  if (p.confirmed >= r.units) return fail("validation", "All requested units are already confirmed.");

  const component = r.component === "unknown" ? "red_cells" : r.component;
  let bloodStock = state.bloodStock;
  const stock = bloodStock.find(
    (s) => s.institutionId === r.institutionId && s.group === r.group && s.component === component,
  );
  if (stock) {
    bloodStock = bloodStock.map((s) =>
      s.id === stock.id ? { ...s, pendingScreening: s.pendingScreening + 1, updatedAt: ctx.now } : s,
    );
  } else {
    bloodStock = [
      ...bloodStock,
      {
        id: `BS-${r.institutionId}-${r.group}-${component}`,
        institutionId: r.institutionId,
        group: r.group,
        component,
        available: 0,
        reserved: 0,
        pendingScreening: 1,
        expiringSoon: 0,
        updatedAt: ctx.now,
      },
    ];
  }
  const donors = state.donors.map((d) => {
    if (d.id !== resp.donorId || d.recognition.credited.includes(resp.id)) return d;
    const inst = state.institutions.find((i) => i.id === r.institutionId)!;
    const date = new Date(ctx.now).toISOString().slice(0, 10);
    return {
      ...d,
      lastDonation: date,
      history: [{ date, facility: inst.name }, ...d.history],
      recognition: {
        points: d.recognition.points + RECOGNITION_POINTS_PER_DONATION,
        credited: [...d.recognition.credited, resp.id],
      },
    };
  });
  let next: DemoState = {
    ...state,
    donors,
    bloodStock,
    responses: state.responses.map((x) =>
      x.id === resp.id ? { ...x, status: "donated" as const, donatedAt: ctx.now, updatedAt: ctx.now } : x,
    ),
  };
  const confirmed = p.confirmed + 1;
  let updated = event(
    r,
    ctx.now,
    "donated",
    `Donation #${resp.donorId} confirmed (collected · pending screening)`,
  );
  next = { ...next, requests: next.requests.map((x) => (x.id === r.id ? updated : x)) };
  if (confirmed >= r.units) {
    updated = next.requests.find((x) => x.id === r.id)!;
    next = closeRequest(
      next,
      updated,
      "fulfilled",
      ctx.now,
      `${confirmed} of ${r.units} units confirmed · request closed`,
    );
  }
  return ok(next);
}

// ---------------------------------------------------------------- donor actions

export function respondToRequest(
  state: DemoState,
  requestId: Id,
  donorId: Id,
  answer: "accept" | "decline",
  ctx: Ctx,
): Result {
  const r = state.requests.find((x) => x.id === requestId);
  const d = state.donors.find((x) => x.id === donorId);
  if (!r || !d) return fail("not_found", "Request or donor not found.");
  if (r.status !== "searching")
    return fail("invalid_transition", "This request is not accepting volunteers.");
  const existing = state.responses.find((x) => x.requestId === requestId && x.donorId === donorId);
  if (existing && existing.status !== "withdrawn" && existing.status !== "released")
    return fail("duplicate", "You already responded to this request.");
  if (answer === "accept") {
    if (!eligibleDonors(state, r).some((x) => x.id === donorId))
      return fail("not_eligible", "You're not available for this request.");
    const p = progress(state, r.id);
    if (p.committed + p.confirmed >= r.units)
      return fail("validation", "Enough volunteers have already committed.");
  }
  const resp: DonorResponse = {
    id: existing?.id ?? `RSP-${requestId}-${donorId}`,
    requestId,
    donorId,
    status: answer === "accept" ? "accepted" : "declined",
    respondedAt: ctx.now,
    updatedAt: ctx.now,
  };
  const text =
    answer === "accept" ? `Volunteer #${donorId} accepted` : `Volunteer #${donorId} declined · no penalty`;
  return ok({
    ...state,
    responses: existing
      ? state.responses.map((x) => (x.id === existing.id ? resp : x))
      : [...state.responses, resp],
    requests: state.requests.map((x) => (x.id === r.id ? event(x, ctx.now, answer, text) : x)),
  });
}

export function withdrawCommitment(state: DemoState, requestId: Id, donorId: Id, ctx: Ctx): Result {
  const resp = state.responses.find((x) => x.requestId === requestId && x.donorId === donorId);
  if (!resp || !COMMITTED.includes(resp.status))
    return fail("invalid_transition", "There is no active commitment to withdraw.");
  return ok({
    ...state,
    responses: state.responses.map((x) =>
      x.id === resp.id ? { ...x, status: "withdrawn" as const, updatedAt: ctx.now } : x,
    ),
    requests: state.requests.map((x) =>
      x.id === requestId
        ? event(x, ctx.now, "withdrawn", `Volunteer #${donorId} withdrew · matching reopened`)
        : x,
    ),
  });
}

export function setDonorAvailability(
  state: DemoState,
  donorId: Id,
  patch: Partial<Pick<Donor, "available" | "optedIn">>,
): Result {
  if (!state.donors.some((d) => d.id === donorId)) return fail("not_found", "Donor not found.");
  return ok({ ...state, donors: state.donors.map((d) => (d.id === donorId ? { ...d, ...patch } : d)) });
}

/**
 * Simulated responses from non-user volunteers after a broadcast (deterministic
 * delays). Called by the store ticker; the user's own donor profile never auto-responds.
 */
export function runSimulatedVolunteers(state: DemoState, ctx: Ctx): DemoState {
  let s = state;
  for (const r of state.requests) {
    if (r.status !== "searching" || !r.verifiedAt) continue;
    for (const d of eligibleDonors(s, r)) {
      if (d.isMe || !d.sim || d.sim.response === "none") continue;
      if (ctx.now - r.verifiedAt < d.sim.afterMs) continue;
      if (s.responses.some((x) => x.requestId === r.id && x.donorId === d.id)) continue;
      const res = respondToRequest(s, r.id, d.id, d.sim.response, { now: r.verifiedAt + d.sim.afterMs });
      if (res.ok) s = res.state;
    }
  }
  return s;
}

// ---------------------------------------------------------------- blood inventory

export type StockFlag = "ok" | "low" | "shortage" | "none" | "expiring";

/** Unreserved units at or below this count flag a line as low (I02 33:1466). */
export const LOW_STOCK_UNRESERVED = 2;

export function stockFlag(s: Pick<BloodStock, "available" | "reserved" | "expiringSoon">): StockFlag {
  if (s.available === 0) return "none";
  if (s.available <= 1) return "shortage";
  if (s.expiringSoon > 0 && s.expiringSoon >= s.available) return "expiring";
  if (s.available - s.reserved <= LOW_STOCK_UNRESERVED) return "low";
  return "ok";
}

/** Low, shortage or empty (not merely expiring) — drives I01/I02 stock alerts. */
export const isStockAlert = (f: StockFlag) => f === "low" || f === "shortage" || f === "none";

// ---------------------------------------------------------------- institution views

/** I03 queue tabs. Active = pending verification + coordinating (searching). */
export type RequestBucket = "verification" | "coordinating" | "closed";

export function requestBucket(r: BloodRequest): RequestBucket {
  if (r.status === "pending_verification") return "verification";
  if (r.status === "searching") return "coordinating";
  return "closed";
}

const URGENCY_RANK: Record<Urgency, number> = { urgent: 0, within_24h: 1, planned: 2 };

/**
 * Facility queue order: open before closed, then urgency, then required-by time. No paid or
 * reward-based priority exists in the model.
 */
export function institutionQueue(state: DemoState, institutionId: Id): BloodRequest[] {
  return state.requests
    .filter((r) => r.institutionId === institutionId)
    .sort((a, b) => {
      const oa = isOpen(a) ? 0 : 1;
      const ob = isOpen(b) ? 0 : 1;
      if (oa !== ob) return oa - ob;
      if (oa === 1) return (b.closedAt ?? b.neededBy) - (a.closedAt ?? a.neededBy);
      return URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency] || a.neededBy - b.neededBy;
    });
}

/** Blood stock summed per group (all components) for the I01 summary. */
export function stockByGroup(state: DemoState, institutionId: Id) {
  return BLOOD_GROUPS.map((group) => {
    const rows = state.bloodStock.filter((s) => s.institutionId === institutionId && s.group === group);
    const sum = (k: "available" | "reserved" | "pendingScreening" | "expiringSoon") =>
      rows.reduce((n, s) => n + s[k], 0);
    const total = {
      group,
      available: sum("available"),
      reserved: sum("reserved"),
      pendingScreening: sum("pendingScreening"),
      expiringSoon: sum("expiringSoon"),
    };
    return { ...total, flag: stockFlag(total) };
  });
}

export interface AdjustBloodInput {
  stockId: Id;
  kind: "add" | "approve" | "remove";
  units: number;
  reason: string;
  expiry?: string;
}

/** Adjust blood inventory. Only explicitly approved screened units become available. */
export function adjustBloodStock(state: DemoState, input: AdjustBloodInput, ctx: Ctx): Result {
  const s = state.bloodStock.find((x) => x.id === input.stockId);
  if (!s) return fail("not_found", "Stock line not found.");
  if (!isPositiveInt(input.units))
    return fail("invalid_quantity", "Enter a whole number of units (at least 1).");
  if (!input.reason.trim()) return fail("validation", "Add an audit reason.");
  let next: BloodStock;
  if (input.kind === "approve") {
    if (input.units > s.pendingScreening)
      return fail("insufficient_stock", `Only ${s.pendingScreening} units are pending screening.`, {
        max: s.pendingScreening,
      });
    next = { ...s, pendingScreening: s.pendingScreening - input.units, available: s.available + input.units };
  } else if (input.kind === "add") {
    if (!input.expiry) return fail("validation", "Add the expiry date.");
    if (Date.parse(input.expiry) <= ctx.now)
      return fail("validation", "Expired units can't be added as available.");
    next = { ...s, available: s.available + input.units };
  } else {
    if (input.units > s.available - s.reserved)
      return fail("insufficient_stock", `Only ${s.available - s.reserved} unreserved units can be removed.`, {
        max: s.available - s.reserved,
      });
    next = {
      ...s,
      available: s.available - input.units,
      expiringSoon: Math.min(s.expiringSoon, s.available - input.units),
    };
  }
  next = { ...next, updatedAt: ctx.now };
  return ok({
    ...state,
    counters: { ...state.counters, seq: state.counters.seq + 1 },
    bloodStock: state.bloodStock.map((x) => (x.id === s.id ? next : x)),
    bloodAdjustments: [
      ...state.bloodAdjustments,
      {
        id: `BADJ-${state.counters.seq}`,
        stockId: s.id,
        kind: input.kind,
        units: input.units,
        reason: input.reason.trim(),
        expiry: input.expiry,
        at: ctx.now,
      },
    ],
  });
}

// ---------------------------------------------------------------- patient views (U07 / U08)

/** The patient's own requests, newest first. */
export function myRequests(state: DemoState): BloodRequest[] {
  return state.requests.filter((r) => r.mine).sort((a, b) => b.createdAt - a.createdAt);
}

/** Next wider radius stop for "Expand to … km", or null at the widest stop. */
export function nextRadius(km: number): number | null {
  return RADIUS_OPTIONS.find((r) => r > km) ?? null;
}

/** Approximate 2 km distance band shown on masked volunteer cards (never the exact distance). */
export function distanceBand(km: number): { from: number; to: number } {
  const from = Math.max(0, Math.floor(km / 2) * 2);
  return { from, to: from + 2 };
}
