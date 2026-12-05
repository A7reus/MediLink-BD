import { describe, expect, it } from "vitest";
import {
  inArea,
  isComfortablyVisible,
  nextSnap,
  SHEET_PEEK,
  sheetHeights,
  snapFor,
} from "../discovery/results-map-helpers";

describe("results map helpers", () => {
  it("sheet heights are monotonic and leave the top overlay clear", () => {
    const h = sheetHeights(765);
    expect(h.peek).toBe(SHEET_PEEK);
    expect(h.half).toBeGreaterThan(h.peek);
    expect(h.full).toBeGreaterThan(h.half);
    expect(h.full).toBeLessThanOrEqual(765 - 152);
    const tiny = sheetHeights(200);
    expect(tiny.peek < tiny.half && tiny.half < tiny.full).toBe(true);
  });

  it("cycles peek → half → full → peek", () => {
    expect(nextSnap("peek")).toBe("half");
    expect(nextSnap("half")).toBe("full");
    expect(nextSnap("full")).toBe("peek");
  });

  it("snaps to the nearest point, or one step on a flick", () => {
    const h = { peek: 112, half: 350, full: 600 };
    expect(snapFor(130, h)).toBe("peek");
    expect(snapFor(400, h)).toBe("half");
    expect(snapFor(560, h)).toBe("full");
    expect(snapFor(130, h, 0.8)).toBe("half");
    expect(snapFor(560, h, -0.8)).toBe("half");
  });

  it("checks visibility against overlay padding", () => {
    const b = { south: 0, west: 0, north: 1, east: 1 };
    const size = { w: 400, h: 800 };
    const none = { top: 0, right: 0, bottom: 0, left: 0 };
    expect(isComfortablyVisible({ lat: 0.5, lng: 0.5 }, b, size, none)).toBe(true);
    expect(isComfortablyVisible({ lat: 1.2, lng: 0.5 }, b, size, none)).toBe(false);
    // Hidden behind a 400 px bottom sheet.
    expect(isComfortablyVisible({ lat: 0.2, lng: 0.5 }, b, size, { ...none, bottom: 400 })).toBe(false);
    expect(isComfortablyVisible({ lat: 0.5, lng: 0.5 }, b, { w: 0, h: 0 }, none)).toBe(false);
  });

  it("filters results to the searched map area", () => {
    const items = [
      { id: "a", pharmacy: { geo: { lat: 23.9, lng: 90.25 } } },
      { id: "b", pharmacy: { geo: { lat: 24.1, lng: 90.25 } } },
    ];
    const out = inArea(items, { south: 23.8, west: 90.2, north: 24.0, east: 90.3 });
    expect(out.map((i) => i.id)).toEqual(["a"]);
  });
});
