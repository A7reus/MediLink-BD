import { describe, expect, it } from "vitest";
import {
  aerialKm,
  boundsOf,
  DEMO_BOUNDS,
  DEMO_ORIGIN,
  haversineKm,
  inBounds,
  legacyMapPoint,
  quadrantOf,
  radiusBounds,
  withinRadius,
} from "../geo";
import { aerialDistanceLabel } from "@/i18n/medicine";

const JU = { lat: 23.8816, lng: 90.2667 };
const DHAMRAI = { lat: 23.9105, lng: 90.2133 };

describe("haversine", () => {
  it("is zero for the same point and symmetric", () => {
    expect(haversineKm(JU, JU)).toBe(0);
    expect(haversineKm(JU, DHAMRAI)).toBeCloseTo(haversineKm(DHAMRAI, JU), 10);
  });
  it("matches known distances (1° latitude ≈ 111.2 km; JU → Dhamrai ≈ 6.3 km)", () => {
    expect(haversineKm({ lat: 23, lng: 90 }, { lat: 24, lng: 90 })).toBeCloseTo(111.19, 1);
    expect(haversineKm(JU, DHAMRAI)).toBeGreaterThan(6.0);
    expect(haversineKm(JU, DHAMRAI)).toBeLessThan(6.6);
  });
  it("rounds aerial distances to 0.1 km", () => {
    expect(aerialKm(DEMO_ORIGIN, DEMO_ORIGIN)).toBe(0);
    expect(aerialKm(JU, DHAMRAI)).toBe(Math.round(haversineKm(JU, DHAMRAI) * 10) / 10);
  });
});

describe("radius, bounds and zones", () => {
  const pts = [
    { id: "near", geo: { lat: 23.8766, lng: 90.2665 } },
    { id: "mid", geo: JU },
    { id: "far", geo: DHAMRAI },
  ];
  it("filters by radius (inclusive), nearest first", () => {
    expect(withinRadius(pts, DEMO_ORIGIN, 1, (p) => p.geo).map((x) => x.item.id)).toEqual(["near", "mid"]);
    expect(withinRadius(pts, DEMO_ORIGIN, 20, (p) => p.geo).map((x) => x.item.id)).toEqual([
      "near",
      "mid",
      "far",
    ]);
    const d = haversineKm(DEMO_ORIGIN, JU);
    expect(withinRadius(pts, DEMO_ORIGIN, d, (p) => p.geo).map((x) => x.item.id)).toContain("mid");
  });
  it("computes bounds and membership", () => {
    expect(boundsOf([])).toBeNull();
    expect(boundsOf([JU, DHAMRAI])).toEqual({
      south: JU.lat,
      west: DHAMRAI.lng,
      north: DHAMRAI.lat,
      east: JU.lng,
    });
    expect(inBounds(DEMO_ORIGIN, DEMO_BOUNDS)).toBe(true);
    expect(inBounds({ lat: 23.81, lng: 90.41 }, DEMO_BOUNDS)).toBe(false); // central Dhaka
  });
  it("radius bounds contain the whole ring", () => {
    const b = radiusBounds(DEMO_ORIGIN, 5);
    expect(haversineKm(DEMO_ORIGIN, { lat: b.north, lng: DEMO_ORIGIN.lng })).toBeCloseTo(5, 2);
    expect(haversineKm(DEMO_ORIGIN, { lat: DEMO_ORIGIN.lat, lng: b.east })).toBeCloseTo(5, 1);
  });
  it("assigns coarse compass quadrants", () => {
    expect(quadrantOf(DEMO_ORIGIN, { lat: 23.95, lng: 90.27 })).toBe("north");
    expect(quadrantOf(DEMO_ORIGIN, { lat: 23.8, lng: 90.27 })).toBe("south");
    expect(quadrantOf(DEMO_ORIGIN, { lat: 23.88, lng: 90.33 })).toBe("east");
    expect(quadrantOf(DEMO_ORIGIN, DHAMRAI)).toBe("west");
  });
  it("projects onto the legacy static map with the origin on the 'You' pin", () => {
    expect(legacyMapPoint(DEMO_ORIGIN)).toEqual({ x: 700, y: 1266 });
    const p = legacyMapPoint(DHAMRAI);
    expect(p.x).toBeLessThan(700);
    expect(p.y).toBeLessThan(1266);
  });
});

describe("aerial distance labels", () => {
  it("labels approximate straight-line distance in EN and BN", () => {
    expect(aerialDistanceLabel(3.24, "en")).toBe("≈ 3.2 km aerial");
    expect(aerialDistanceLabel(11.7, "en")).toBe("≈ 12 km aerial");
    expect(aerialDistanceLabel(3.24, "bn")).toBe("≈ ৩.২ কিমি (সরলরেখায়)");
  });
});
