/**
 * Stable patient URLs shared by U01 (home), U02 (search) and U03 (results).
 *
 * U02 → U03 contract: `/patient/results/?variant=<variantId>&qty=<n>&radius=<km>`
 *   - variant: MedicineVariant.id (e.g. "paracetamol-500")
 *   - qty: whole number ≥ 1, always in the variant's sale unit (tablets, sachets…), even when the
 *     patient counted in packs (2 strips of 10 → qty=20)
 *   - radius: one of RADIUS_STOPS (2 | 5 | 10 | 20) km
 *
 * U01 → U02: `/patient/medicines/?q=<text>[&variant=<id>][&qty=<n>][&radius=<km>]` — all optional;
 * `qty=0` (or any non-whole number) opens U02 in its invalid-quantity state (28:1386).
 */
import { RADIUS_STOPS, type RadiusKm } from "@/components/ui/RadiusSlider";

export const DEFAULT_RADIUS: RadiusKm = 5;
/** Variant returned by the simulated barcode scanner. */
export const DEMO_SCAN_VARIANT = "paracetamol-500";
/** U01 "In stock near …" shortcuts (Figma 18:271 / 19:312). */
export const HOME_SHORTCUTS = ["ors-sachet", "cetirizine-10", "amlodipine-5", "omeprazole-20"];

export function toRadius(raw: string | null | undefined): RadiusKm | null {
  const n = Number(raw);
  return (RADIUS_STOPS as readonly number[]).includes(n) ? (n as RadiusKm) : null;
}

export function searchHref(p: { q?: string; variant?: string; qty?: number | string; radius?: number } = {}) {
  const sp = new URLSearchParams();
  if (p.q) sp.set("q", p.q);
  if (p.variant) sp.set("variant", p.variant);
  if (p.qty !== undefined && p.qty !== "") sp.set("qty", String(p.qty));
  if (p.radius) sp.set("radius", String(p.radius));
  const qs = sp.toString();
  return `/patient/medicines/${qs ? `?${qs}` : ""}`;
}

export function resultsHref(p: { variant: string; qty: number; radius: number }) {
  const sp = new URLSearchParams({ variant: p.variant, qty: String(p.qty), radius: String(p.radius) });
  return `/patient/results/?${sp.toString()}`;
}

export const pharmacyHref = (id: string) => `/patient/pharmacy/?id=${encodeURIComponent(id)}`;
export const MAP_HREF = "/patient/results/?view=map";
