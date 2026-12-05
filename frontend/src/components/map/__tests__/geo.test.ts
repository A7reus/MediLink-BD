import { describe, expect, it } from "vitest";
import { createClusterIndex } from "../cluster";
import {
  DEMO_LOCATION,
  OSM_TILE_URL,
  boundsCenter,
  boundsOfPoints,
  clampZoom,
  classifyFix,
  classifyGeoError,
  ensureMinSpan,
  fitInsetsToSize,
  isInBangladesh,
  isValidLatLng,
  normalizeInsets,
  offsetNorth,
  paddedCenterShift,
  resolveTileConfig,
} from "../geo";

const JU = { lat: 23.8817, lng: 90.2675 };
const SAVAR = { lat: 23.8583, lng: 90.2667 };
const DHAMRAI = { lat: 23.9083, lng: 90.2131 };

describe("location validation", () => {
  it("keeps the demo default near JU / Savar and inside Bangladesh", () => {
    expect(DEMO_LOCATION).toEqual({ lat: 23.88, lng: 90.27 });
    expect(isInBangladesh(DEMO_LOCATION)).toBe(true);
  });

  it("accepts fixes in Bangladesh and rejects far-away or invalid ones", () => {
    expect(classifyFix(JU)).toBe("ok");
    expect(classifyFix({ lat: 22.33, lng: 91.83 })).toBe("ok"); // Chattogram
    expect(classifyFix({ lat: 51.5, lng: -0.12 })).toBe("outside"); // London
    expect(classifyFix({ lat: 28.6, lng: 77.2 })).toBe("outside"); // Delhi
    expect(classifyFix({ lat: Number.NaN, lng: 90 })).toBe("unavailable");
    expect(classifyFix({ lat: 123, lng: 90 })).toBe("unavailable");
    expect(classifyFix(null)).toBe("unavailable");
    expect(isValidLatLng({ lat: 0, lng: 0 })).toBe(true);
  });

  it("maps geolocation error codes", () => {
    expect(classifyGeoError(1)).toBe("denied");
    expect(classifyGeoError(2)).toBe("unavailable");
    expect(classifyGeoError(3)).toBe("timeout");
    expect(classifyGeoError(undefined)).toBe("unavailable");
  });
});

describe("bounds", () => {
  it("computes the smallest bounds containing every valid point", () => {
    expect(boundsOfPoints([])).toBeNull();
    const b = boundsOfPoints([JU, SAVAR, DHAMRAI, { lat: Number.NaN, lng: 1 }]);
    expect(b).toEqual({ south: SAVAR.lat, north: DHAMRAI.lat, west: DHAMRAI.lng, east: JU.lng });
    expect(boundsCenter(b!).lat).toBeCloseTo((SAVAR.lat + DHAMRAI.lat) / 2);
  });

  it("grows a single point to a minimum span so fit never hits max zoom", () => {
    const b = ensureMinSpan(boundsOfPoints([JU])!, 0.01);
    expect(b.north - b.south).toBeCloseTo(0.01);
    expect(b.east - b.west).toBeCloseTo(0.01);
    expect(boundsCenter(b).lat).toBeCloseTo(JU.lat);
    const wide = { south: 23, north: 24, west: 90, east: 91 };
    expect(ensureMinSpan(wide, 0.01)).toEqual(wide);
  });

  it("places a ring label due north by the radius", () => {
    const p = offsetNorth(JU, 1113.2);
    expect(p.lng).toBe(JU.lng);
    expect(p.lat - JU.lat).toBeCloseTo(0.01, 4);
  });

  it("clamps zoom", () => {
    expect(clampZoom(25)).toBe(19);
    expect(clampZoom(1)).toBe(3);
    expect(clampZoom(Number.NaN)).toBe(14);
  });
});

describe("padding", () => {
  it("normalizes partial, numeric and invalid insets", () => {
    expect(normalizeInsets()).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
    expect(normalizeInsets(12)).toEqual({ top: 12, right: 12, bottom: 12, left: 12 });
    expect(normalizeInsets({ bottom: 240.4, left: -5 })).toEqual({ top: 0, right: 0, bottom: 240, left: 0 });
  });

  it("shifts the camera centre so a point sits in the visible area", () => {
    // A 300px bottom sheet: centre the map 150px below the point so it shows above the sheet.
    expect(paddedCenterShift({ top: 0, right: 0, bottom: 300, left: 0 })).toEqual({ x: 0, y: 150 });
    expect(paddedCenterShift({ top: 40, right: 0, bottom: 0, left: 360 })).toEqual({ x: -180, y: -20 });
  });

  it("scales padding down so some map always stays visible", () => {
    const ins = fitInsetsToSize({ top: 100, right: 0, bottom: 700, left: 0 }, 390, 600, 48);
    expect(ins.top + ins.bottom).toBeLessThanOrEqual(600 - 48);
    expect(ins.bottom).toBeGreaterThan(ins.top);
    const ok = { top: 10, right: 10, bottom: 10, left: 10 };
    expect(fitInsetsToSize(ok, 390, 600)).toEqual(ok);
  });
});

describe("tile provider config", () => {
  it("defaults to OSM with max zoom 19", () => {
    expect(resolveTileConfig({})).toEqual({ url: OSM_TILE_URL, maxZoom: 19, providerAttribution: null });
  });

  it("accepts a valid template override with its attribution", () => {
    const c = resolveTileConfig({
      url: "https://tiles.example.org/{z}/{x}/{y}.png",
      attribution: "Example Tiles",
    });
    expect(c.url).toBe("https://tiles.example.org/{z}/{x}/{y}.png");
    expect(c.providerAttribution).toBe("Example Tiles");
  });

  it("rejects malformed templates", () => {
    expect(resolveTileConfig({ url: "javascript:alert(1)/{z}/{x}/{y}" }).url).toBe(OSM_TILE_URL);
    expect(resolveTileConfig({ url: "https://tiles.example.org/{z}.png", attribution: "X" })).toEqual({
      url: OSM_TILE_URL,
      maxZoom: 19,
      providerAttribution: null,
    });
  });
});

describe("clustering", () => {
  const points = [
    { id: "a", position: { lat: 23.8801, lng: 90.2701 } },
    { id: "b", position: { lat: 23.8803, lng: 90.2704 } },
    { id: "c", position: { lat: 23.8806, lng: 90.2699 } },
    { id: "far", position: { lat: 23.95, lng: 90.15 } },
  ];
  const view = { south: 23.7, west: 90.0, north: 24.1, east: 90.5 };

  it("groups nearby points at low zoom and splits them when zoomed in", () => {
    const index = createClusterIndex(points);
    const low = index.items(view, 12);
    const cluster = low.find((i) => i.kind === "cluster");
    expect(cluster && cluster.kind === "cluster" && cluster.count).toBe(3);
    expect(cluster && cluster.kind === "cluster" && cluster.ids).toEqual(["a", "b", "c"]);
    expect(low.some((i) => i.kind === "point" && i.id === "far")).toBe(true);
    if (cluster?.kind !== "cluster") throw new Error("expected a cluster");
    expect(index.expansionZoom(cluster.clusterId)).toBeGreaterThan(12);
    const high = index.items(view, 18);
    expect(high.filter((i) => i.kind === "point")).toHaveLength(4);
  });

  it("only returns items inside the requested bounds", () => {
    const index = createClusterIndex(points);
    const items = index.items({ south: 23.9, west: 90.1, north: 24.0, east: 90.2 }, 18);
    expect(items).toEqual([{ kind: "point", id: "far", position: { lat: 23.95, lng: 90.15 } }]);
  });
});
