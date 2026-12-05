/**
 * Pure geo + camera helpers for the live map engine (no Leaflet, no DOM — unit-tested).
 * `LatLng` is deliberately local so the engine does not depend on `src/domain/*`.
 */

export type LatLng = { lat: number; lng: number };

/** South-west / north-east corners. */
export type GeoBounds = { south: number; west: number; north: number; east: number };

/** Pixel insets kept clear of overlays and bottom sheets. */
export type Insets = { top: number; right: number; bottom: number; left: number };

/** Demo default: near Jahangirnagar University, Savar. Always labelled "demo" in the UI. */
export const DEMO_LOCATION: LatLng = { lat: 23.88, lng: 90.27 };
export const DEFAULT_ZOOM = 14;
export const MIN_ZOOM = 3;
export const MAX_ZOOM = 19;

/** Generous Bangladesh bounding box (mainland + coastal islands). */
export const BANGLADESH_BOUNDS: GeoBounds = { south: 20.4, west: 87.9, north: 26.8, east: 92.8 };

export const ZERO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

export function isValidLatLng(p: Partial<LatLng> | null | undefined): p is LatLng {
  return (
    !!p &&
    typeof p.lat === "number" &&
    typeof p.lng === "number" &&
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    Math.abs(p.lat) <= 90 &&
    Math.abs(p.lng) <= 180
  );
}

export function containsPoint(b: GeoBounds, p: LatLng): boolean {
  return p.lat >= b.south && p.lat <= b.north && p.lng >= b.west && p.lng <= b.east;
}

export function isInBangladesh(p: LatLng): boolean {
  return containsPoint(BANGLADESH_BOUNDS, p);
}

/** Outcome of a "Use my location" attempt. Anything but `ok` keeps the demo location. */
export type LocateStatus = "ok" | "outside" | "denied" | "unavailable" | "timeout" | "unsupported";

/** Validate a device fix: invalid or far outside Bangladesh → keep the demo location. */
export function classifyFix(p: Partial<LatLng> | null | undefined): "ok" | "outside" | "unavailable" {
  if (!isValidLatLng(p)) return "unavailable";
  return isInBangladesh(p) ? "ok" : "outside";
}

/** Map a `GeolocationPositionError.code` (1 denied, 2 unavailable, 3 timeout) to a status. */
export function classifyGeoError(code: number | undefined): LocateStatus {
  if (code === 1) return "denied";
  if (code === 3) return "timeout";
  return "unavailable";
}

/** Smallest bounds containing every valid point, or null when there are none. */
export function boundsOfPoints(points: readonly LatLng[]): GeoBounds | null {
  const valid = points.filter((p) => isValidLatLng(p));
  if (valid.length === 0) return null;
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;
  for (const p of valid) {
    south = Math.min(south, p.lat);
    north = Math.max(north, p.lat);
    west = Math.min(west, p.lng);
    east = Math.max(east, p.lng);
  }
  return { south, west, north, east };
}

/**
 * Grow degenerate bounds (a single point, or points on a line) to at least `minSpanDeg`
 * so fitting them never zooms to the tile server's max zoom.
 */
export function ensureMinSpan(b: GeoBounds, minSpanDeg = 0.01): GeoBounds {
  const latPad = Math.max(0, (minSpanDeg - (b.north - b.south)) / 2);
  const lngPad = Math.max(0, (minSpanDeg - (b.east - b.west)) / 2);
  return { south: b.south - latPad, north: b.north + latPad, west: b.west - lngPad, east: b.east + lngPad };
}

export function boundsCenter(b: GeoBounds): LatLng {
  return { lat: (b.south + b.north) / 2, lng: (b.west + b.east) / 2 };
}

/** Fill missing sides with 0 and clamp negatives / non-numbers. */
export function normalizeInsets(p?: Partial<Insets> | number | null): Insets {
  if (typeof p === "number") {
    const v = safePx(p);
    return { top: v, right: v, bottom: v, left: v };
  }
  return {
    top: safePx(p?.top),
    right: safePx(p?.right),
    bottom: safePx(p?.bottom),
    left: safePx(p?.left),
  };
}

function safePx(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
}

export function addInsets(a: Insets, b: Insets): Insets {
  return { top: a.top + b.top, right: a.right + b.right, bottom: a.bottom + b.bottom, left: a.left + b.left };
}

/**
 * Pixel shift from the visible (unpadded) area's centre to the container centre. To show a
 * point centred in the visible area, centre the map on `project(point) + shift`.
 */
export function paddedCenterShift(insets: Insets): { x: number; y: number } {
  return { x: (insets.right - insets.left) / 2, y: (insets.bottom - insets.top) / 2 };
}

/**
 * Insets that leave at least `minVisible` px of map visible on each axis; overly large
 * padding (e.g. an expanded sheet on a short screen) is scaled down proportionally.
 */
export function fitInsetsToSize(insets: Insets, width: number, height: number, minVisible = 48): Insets {
  const scale = (total: number, size: number) =>
    total <= 0 || size - total >= minVisible ? 1 : Math.max(0, (size - minVisible) / total);
  const sx = scale(insets.left + insets.right, width);
  const sy = scale(insets.top + insets.bottom, height);
  return {
    top: Math.floor(insets.top * sy),
    bottom: Math.floor(insets.bottom * sy),
    left: Math.floor(insets.left * sx),
    right: Math.floor(insets.right * sx),
  };
}

/** Point `metres` due north of `p` (used to place a ring's label on its top edge). */
export function offsetNorth(p: LatLng, metres: number): LatLng {
  return { lat: p.lat + metres / 111_320, lng: p.lng };
}

export function clampZoom(z: number, min = MIN_ZOOM, max = MAX_ZOOM): number {
  if (!Number.isFinite(z)) return DEFAULT_ZOOM;
  return Math.min(max, Math.max(min, z));
}

/* ---------------------------------------------------------------- tile provider */

export const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_COPYRIGHT_URL = "https://www.openstreetmap.org/copyright";

export type TileConfig = {
  url: string;
  maxZoom: number;
  /** Extra provider credit (plain text). The linked OSM credit is always shown as well. */
  providerAttribution: string | null;
};

/**
 * Tile provider from `NEXT_PUBLIC_MAP_TILE_URL` / `NEXT_PUBLIC_MAP_TILE_ATTRIBUTION` (both optional).
 * Only http(s) templates containing {z}, {x} and {y} are accepted; anything else falls back to OSM.
 */
export function resolveTileConfig(env: { url?: string; attribution?: string }): TileConfig {
  const url = env.url?.trim();
  const valid = !!url && /^https?:\/\//.test(url) && ["{z}", "{x}", "{y}"].every((k) => url.includes(k));
  const attribution = env.attribution?.trim();
  return {
    url: valid ? url : OSM_TILE_URL,
    maxZoom: MAX_ZOOM,
    providerAttribution: valid && attribution ? attribution : null,
  };
}
