/**
 * Geometry for the bundled OSM reference image (`/maps/osm-savar-dhamrai-muted.png`, 1536² px).
 * Positions are in source-image pixels (Pharmacy.map, as in the Figma crops in
 * `.figma-ref/map-crops.json`). A view is a uniform scale plus a translation in display pixels;
 * every view is clamped so the image always covers the viewport (bounded pan).
 */
export const MAP_SRC = "/maps/osm-savar-dhamrai-muted.png";
export const MAP_SIZE = 1536;
/** "You · Savar" — the demo patient's area centre (Figma 21:553). */
export const YOU = { x: 700, y: 1266 } as const;
/** Source pixels per km: the Figma 5 km ring is 414 px across at 0.72 scale (≈ 57.5 px/km). */
export const PX_PER_KM = 57.45;
export const MAX_SCALE = 2;

export interface Point {
  x: number;
  y: number;
}
export interface View {
  scale: number;
  /** Translation of the image's top-left corner in display px (≤ 0). */
  x: number;
  y: number;
}
export interface Size {
  w: number;
  h: number;
}

/** Smallest scale at which the image still covers the viewport. */
export const minScale = ({ w, h }: Size) => Math.max(w, h, 1) / MAP_SIZE;

export function clampView(v: View, size: Size): View {
  const scale = Math.min(MAX_SCALE, Math.max(minScale(size), v.scale));
  const span = MAP_SIZE * scale;
  const clamp = (n: number, viewport: number) => Math.min(0, Math.max(viewport - span, n));
  return { scale, x: clamp(v.x, size.w), y: clamp(v.y, size.h) };
}

/** View with `p` at the centre of `focus` (defaults to the viewport centre). */
export function centerOn(p: Point, scale: number, size: Size, focus?: Point): View {
  const f = focus ?? { x: size.w / 2, y: size.h / 2 };
  return clampView({ scale, x: f.x - p.x * scale, y: f.y - p.y * scale }, size);
}

/** View fitting every point with `pad` display px around them, never above `maxScale`. */
export function fitPoints(points: Point[], size: Size, pad: number, maxScale = 1): View {
  if (!points.length) return centerOn(YOU, maxScale, size);
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sx = (size.w - 2 * pad) / Math.max(1, x1 - x0);
  const sy = (size.h - 2 * pad) / Math.max(1, y1 - y0);
  const scale = Math.min(maxScale, sx, sy);
  return centerOn({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, scale, size);
}

/** Zoom by `factor` keeping the display point `at` fixed. */
export function zoomAt(v: View, factor: number, at: Point, size: Size): View {
  const scale = Math.min(MAX_SCALE, Math.max(minScale(size), v.scale * factor));
  const k = scale / v.scale;
  return clampView({ scale, x: at.x - (at.x - v.x) * k, y: at.y - (at.y - v.y) * k }, size);
}

export const toScreen = (p: Point, v: View): Point => ({ x: v.x + p.x * v.scale, y: v.y + p.y * v.scale });

/** Is the source point visible inside the viewport inset by `inset` display px? */
export function isVisible(
  p: Point,
  v: View,
  size: Size,
  inset: Partial<Record<"t" | "r" | "b" | "l", number>> = {},
) {
  const s = toScreen(p, v);
  return (
    s.x >= (inset.l ?? 0) &&
    s.x <= size.w - (inset.r ?? 0) &&
    s.y >= (inset.t ?? 0) &&
    s.y <= size.h - (inset.b ?? 0)
  );
}

/** Diameter in display px of a radius ring of `km` around the patient. */
export const ringDiameter = (km: number, v: View) => 2 * km * PX_PER_KM * v.scale;
