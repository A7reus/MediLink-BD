import {
  donorAreaClusters,
  donorDistanceKm,
  eligibleDonors,
  progress,
  RADIUS_OPTIONS,
  responsesFor,
  type DonorAreaCluster,
} from "@/domain/blood/blood";
import type { BloodRequest, DemoState, Donor, DonorResponse } from "@/domain/types";

/**
 * U5 — pure helpers for the blood matching map and its "Demo only" controls. The controls only
 * pick *which* volunteer / response a demo step acts on; every state change still goes through
 * the same domain actions the donor and institution portals use (respond / withdraw / verify /
 * confirm), so all three views stay consistent.
 */

const COMMITTED: DonorResponse["status"][] = ["accepted", "scheduled"];

/** Eligible volunteers per radius stop (2/5/10/20 km) for the radius control. */
export function eligibleByRadius(state: DemoState, req: BloodRequest): Array<{ km: number; count: number }> {
  return RADIUS_OPTIONS.map((km) => ({ km, count: eligibleDonors(state, { ...req, radiusKm: km }).length }));
}

/**
 * Next simulated volunteer to answer "yes": scripted responders first, then the nearest eligible;
 * never the user's own donor profile,
 * not already responded, ties by id. Null when nobody is left or the request is not searching
 * (nothing is broadcast before facility verification) or enough volunteers are committed.
 */
export function nextDemoVolunteer(state: DemoState, req: BloodRequest): Donor | null {
  if (req.status !== "searching") return null;
  const p = progress(state, req.id);
  if (p.committed + p.confirmed >= req.units) return null;
  const answered = new Set(
    responsesFor(state, req.id)
      .filter((r) => r.status !== "withdrawn" && r.status !== "released")
      .map((r) => r.donorId),
  );
  const withdrawn = new Set(
    responsesFor(state, req.id)
      .filter((r) => r.status === "withdrawn")
      .map((r) => r.donorId),
  );
  const pool = eligibleDonors(state, req).filter(
    (d) => !d.isMe && !answered.has(d.id) && !withdrawn.has(d.id),
  );
  // Scripted volunteers (seed `sim.response: "accept"`) answer first — the demo just brings their
  // ticker response forward — then the nearest area cell, ties by id.
  const scripted = (d: Donor) => (d.sim?.response === "accept" ? 0 : 1);
  pool.sort(
    (a, b) =>
      scripted(a) - scripted(b) ||
      donorDistanceKm(state, a, req.institutionId) - donorDistanceKm(state, b, req.institutionId) ||
      a.id.localeCompare(b.id),
  );
  return pool[0] ?? null;
}

/** Most recent active (accepted / scheduled) commitment — the one "Simulate withdrawal" uses. */
export function latestCommitment(state: DemoState, req: BloodRequest): DonorResponse | null {
  if (req.status !== "searching") return null;
  const rs = responsesFor(state, req.id).filter((r) => COMMITTED.includes(r.status));
  rs.sort((a, b) => b.respondedAt - a.respondedAt || b.id.localeCompare(a.id));
  return rs[0] ?? null;
}

/** Earliest active commitment — the one the facility confirms next (scheduled first). */
export function nextConfirmable(state: DemoState, req: BloodRequest): DonorResponse | null {
  if (req.status !== "searching") return null;
  const p = progress(state, req.id);
  if (p.confirmed >= req.units) return null;
  const rs = responsesFor(state, req.id).filter((r) => COMMITTED.includes(r.status));
  rs.sort(
    (a, b) =>
      Number(b.status === "scheduled") - Number(a.status === "scheduled") ||
      a.respondedAt - b.respondedAt ||
      a.id.localeCompare(b.id),
  );
  return rs[0] ?? null;
}

/**
 * Radius of a coarse donor zone (metres): grows gently with the count and with the search
 * radius so zones stay legible at every stop, but never pinpoints a location.
 */
export function zoneRadiusM(count: number, radiusKm: number): number {
  const base = Math.min(1400, 450 + 60 * radiusKm);
  return Math.round(base + Math.min(4, count - 1) * 120);
}

/** Zones shown on the map: aggregates per area cell for the request's current radius. */
export function matchZones(state: DemoState, req: BloodRequest): DonorAreaCluster[] {
  return donorAreaClusters(state, req);
}
