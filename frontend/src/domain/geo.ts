/**
 * Geographic helpers for the demo world (Savar · Jahangirnagar University · Dhamrai · Ashulia ·
 * Hemayetpur). Coordinates are real WGS84 positions; the businesses, stock and donors placed on
 * them are fictional demo data. Distances are straight-line (great-circle) "aerial" distances —
 * never road distances or travel times.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Bounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

/** The demo patient's location ("You · Savar"): Savar Cantonment, beside Jahangirnagar University. */
export const DEMO_ORIGIN: LatLng = { lat: 23.876, lng: 90.266 };

/**
 * Box every seeded coordinate must fall inside: Dhamrai (west) to Aminbazar (east),
 * Hemayetpur/Aminbazar (south) to Zirabo/Baipail/Dhamrai north (north).
 */
export const DEMO_BOUNDS: Bounds = { south: 23.76, west: 90.06, north: 24.0, east: 90.36 };

const EARTH_RADIUS_KM = 6371.0088;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance between two points in km (haversine). */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Aerial distance rounded to 0.1 km — the precision every demo label uses. */
export const aerialKm = (a: LatLng, b: LatLng) => Math.round(haversineKm(a, b) * 10) / 10;

/** Items whose position lies within `radiusKm` of `centre` (inclusive), nearest first. */
export function withinRadius<T>(
  items: readonly T[],
  centre: LatLng,
  radiusKm: number,
  geoOf: (item: T) => LatLng,
): { item: T; km: number }[] {
  return items
    .map((item) => ({ item, km: haversineKm(centre, geoOf(item)) }))
    .filter((x) => x.km <= radiusKm)
    .sort((a, b) => a.km - b.km);
}

/** Smallest box containing every point (null for none). */
export function boundsOf(points: readonly LatLng[]): Bounds | null {
  if (!points.length) return null;
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return {
    south: Math.min(...lats),
    west: Math.min(...lngs),
    north: Math.max(...lats),
    east: Math.max(...lngs),
  };
}

export const inBounds = (p: LatLng, b: Bounds) =>
  p.lat >= b.south && p.lat <= b.north && p.lng >= b.west && p.lng <= b.east;

/** Box around `centre` that contains a circle of `radiusKm` (for fitting a radius ring). */
export function radiusBounds(centre: LatLng, radiusKm: number): Bounds {
  const dLat = radiusKm / 111.195;
  const dLng = radiusKm / (111.195 * Math.cos(rad(centre.lat)));
  return {
    south: centre.lat - dLat,
    west: centre.lng - dLng,
    north: centre.lat + dLat,
    east: centre.lng + dLng,
  };
}

export type Quadrant = "north" | "east" | "south" | "west";

/** Coarse compass quadrant of `p` as seen from `from` (used for aggregate donor zones only). */
export function quadrantOf(from: LatLng, p: LatLng): Quadrant {
  const dy = p.lat - from.lat;
  const dx = (p.lng - from.lng) * Math.cos(rad(from.lat));
  if (Math.abs(dy) >= Math.abs(dx)) return dy >= 0 ? "north" : "south";
  return dx >= 0 ? "east" : "west";
}

// ---------------------------------------------------------------- legacy static map

/**
 * Linear projection onto the bundled static OSM reference image (1536² px, ≈ 57.45 px/km) used
 * until the live map replaces it. Anchored so DEMO_ORIGIN lands on the Figma "You · Savar" pin.
 */
const LEGACY_YOU_PX = { x: 700, y: 1266 };
const LEGACY_PX_PER_KM = 57.45;
export function legacyMapPoint(p: LatLng): { x: number; y: number } {
  const kmEast = (p.lng - DEMO_ORIGIN.lng) * 111.195 * Math.cos(rad(DEMO_ORIGIN.lat));
  const kmNorth = (p.lat - DEMO_ORIGIN.lat) * 111.195;
  const clamp = (n: number) => Math.round(Math.min(1500, Math.max(36, n)));
  return {
    x: clamp(LEGACY_YOU_PX.x + kmEast * LEGACY_PX_PER_KM),
    y: clamp(LEGACY_YOU_PX.y - kmNorth * LEGACY_PX_PER_KM),
  };
}
