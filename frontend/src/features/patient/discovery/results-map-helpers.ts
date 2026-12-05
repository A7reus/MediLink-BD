/**
 * Pure helpers for the U03 live results map: bottom-sheet snap geometry, "is this pin comfortably
 * visible" checks (so selecting a row only moves the camera when needed) and "search this area".
 */
import type { Bounds, LatLng } from "@/domain/geo";

export type SheetSnap = "peek" | "half" | "full";
export const SHEET_SNAPS: readonly SheetSnap[] = ["peek", "half", "full"];
/** Peek: the handle + the one-line summary (or the compact preview header). */
export const SHEET_PEEK = 112;
/** Never cover the top overlay (back, medicine summary, view toggle) when fully open. */
export const SHEET_TOP_CLEARANCE = 152;

/** Sheet heights (px) for a map container of `containerH` px. Monotonic: peek < half < full. */
export function sheetHeights(containerH: number): Record<SheetSnap, number> {
  const full = Math.max(SHEET_PEEK + 2, containerH - SHEET_TOP_CLEARANCE);
  const half = Math.min(full - 1, Math.max(SHEET_PEEK + 1, Math.round(containerH * 0.46)));
  return { peek: SHEET_PEEK, half, full };
}

/** Next snap for the handle button / Enter / Space: peek → half → full → peek. */
export const nextSnap = (s: SheetSnap): SheetSnap => SHEET_SNAPS[(SHEET_SNAPS.indexOf(s) + 1) % 3];

/**
 * Snap after a drag ends at `height` px. A quick flick (|velocity| ≥ 0.5 px/ms, positive = up)
 * moves one step in its direction; otherwise the nearest snap wins.
 */
export function snapFor(height: number, heights: Record<SheetSnap, number>, velocity = 0): SheetSnap {
  if (Math.abs(velocity) >= 0.5) {
    const up = velocity > 0;
    const order = SHEET_SNAPS.filter((s) => (up ? heights[s] > height : heights[s] < height));
    if (order.length) return up ? order[0] : order[order.length - 1];
  }
  let best: SheetSnap = "peek";
  for (const s of SHEET_SNAPS) if (Math.abs(heights[s] - height) < Math.abs(heights[best] - height)) best = s;
  return best;
}

export type Size = { w: number; h: number };
export type Pad = { top: number; right: number; bottom: number; left: number };

/**
 * Is `p` inside the part of the map not hidden by overlays (`pad` px) plus a `margin` px comfort
 * zone? Uses a linear lat/lng ↔ px mapping, which is accurate enough at city zoom levels.
 */
export function isComfortablyVisible(p: LatLng, bounds: Bounds, size: Size, pad: Pad, margin = 32): boolean {
  if (size.w <= 0 || size.h <= 0) return false;
  const x = ((p.lng - bounds.west) / (bounds.east - bounds.west)) * size.w;
  const y = ((bounds.north - p.lat) / (bounds.north - bounds.south)) * size.h;
  return (
    x >= pad.left + margin &&
    x <= size.w - pad.right - margin &&
    y >= pad.top + margin &&
    y <= size.h - pad.bottom - margin
  );
}

/** Results whose pharmacy lies inside `bounds` (the "Search this area" filter). */
export function inArea<T extends { pharmacy: { geo: LatLng } }>(items: readonly T[], bounds: Bounds): T[] {
  return items.filter(
    ({ pharmacy: { geo } }) =>
      geo.lat >= bounds.south && geo.lat <= bounds.north && geo.lng >= bounds.west && geo.lng <= bounds.east,
  );
}
