import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import path from "node:path";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { patientRouteMotion } from "@/components/shell/RouteTransition";
import { cssVar, cubicBezier, DURATION, EASING, EASING_POINTS, usePresence } from "@/lib/motion";
import { Button } from "../Button";
import { Dialog } from "../Dialog";
import { AnimatedNumber, useFlashOnChange, useListPresence } from "../motion";
import { Toast, ToastRegion } from "../Toast";

afterEach(cleanup);

/** jsdom has no matchMedia (= reduced motion in `prefersReducedMotion`); emulate a browser. */
function mockMotion(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    (query: string) =>
      ({
        matches: reduce && query.includes("reduce"),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

describe("motion tokens", () => {
  const css = readFileSync(path.resolve(__dirname, "../../../app/globals.css"), "utf8");

  it("mirrors every duration and easing CSS custom property", () => {
    for (const [name, ms] of Object.entries(DURATION)) {
      const varName = cssVar.dur(name as keyof typeof DURATION).slice(4, -1);
      expect(css).toContain(`${varName}: ${ms}ms;`);
      expect(css).toContain(`${varName}: 0ms;`); // collapses under reduced motion
    }
    for (const [name, value] of Object.entries(EASING)) {
      const varName = cssVar.ease(name as keyof typeof EASING).slice(4, -1);
      expect(css).toContain(`${varName}: ${value};`);
    }
  });

  it("keeps durations inside the brief's ranges", () => {
    expect(DURATION.press).toBeGreaterThanOrEqual(80);
    expect(DURATION.press).toBeLessThanOrEqual(150);
    expect(DURATION.select).toBeLessThanOrEqual(220);
    expect(DURATION.route).toBeLessThanOrEqual(280);
    expect(DURATION.sheet).toBeLessThanOrEqual(360);
  });

  it("evaluates cubic-bezier easings", () => {
    const ease = cubicBezier(EASING_POINTS.out);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeGreaterThan(0.5); // ease-out front-loads progress
  });
});

describe("patientRouteMotion", () => {
  it("pushes deeper, pops shallower and fades between tabs", () => {
    expect(patientRouteMotion("/patient/medicines/", "/patient/results/")).toBe("push");
    expect(patientRouteMotion("/patient/pharmacy/", "/patient/results/")).toBe("pop");
    expect(patientRouteMotion("/patient/checkout/", "/patient/orders/")).toBe("push");
    expect(patientRouteMotion("/patient/", "/patient/orders/")).toBe("fade");
    expect(patientRouteMotion("/patient/profile/", "/patient/donor/")).toBe("fade");
    expect(patientRouteMotion("/patient/unknown/", "/patient/")).toBe("fade");
  });
});

describe("usePresence", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps the last value while closing, then unmounts", () => {
    mockMotion(false);
    const { result, rerender } = renderHook(({ v }) => usePresence(v, 200), {
      initialProps: { v: "a" as string | null },
    });
    expect(result.current).toMatchObject({ value: "a", state: "open", present: true });
    rerender({ v: null });
    expect(result.current).toMatchObject({ value: "a", state: "closed", present: true });
    act(() => vi.advanceTimersByTime(200));
    expect(result.current).toMatchObject({ value: null, present: false });
  });

  it("unmounts at once under reduced motion", () => {
    mockMotion(true);
    const { result, rerender } = renderHook(({ v }) => usePresence(v, 200), {
      initialProps: { v: "a" as string | null },
    });
    rerender({ v: null });
    expect(result.current.present).toBe(false);
  });
});

describe("Dialog exit", () => {
  afterEach(() => vi.unstubAllGlobals());

  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Open</Button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Confirm">
          <Button onClick={() => setOpen(false)}>Close it</Button>
        </Dialog>
      </>
    );
  }

  it("is inert and hidden while it animates out, and focus is already back on the opener", async () => {
    mockMotion(false);
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("data-motion")).toBe("dialog");
    expect(dialog.getAttribute("data-state")).toBe("open");
    await user.keyboard("{Escape}");
    // Still in the DOM for the exit animation, but out of the accessibility tree and inert.
    expect(screen.queryByRole("dialog")).toBeNull();
    const closing = document.querySelector('[data-motion="dialog"]')!;
    expect(closing.getAttribute("data-state")).toBe("closed");
    expect(closing.closest("[inert]")).not.toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Open" }));
    await vi.waitFor(() => expect(document.querySelector('[data-motion="dialog"]')).toBeNull());
  });
});

describe("ToastRegion", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("plays the toast exit inert, then removes it", async () => {
    mockMotion(false);
    const { rerender } = render(
      <ToastRegion>
        <Toast>Saved</Toast>
      </ToastRegion>,
    );
    expect(screen.getByRole("status").getAttribute("data-motion")).toBe("toast");
    rerender(<ToastRegion>{null}</ToastRegion>);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("Saved").closest('[data-state="closed"]')).not.toBeNull();
    await vi.waitFor(() => expect(screen.queryByText("Saved")).toBeNull());
  });
});

describe("AnimatedNumber", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("renders the new value immediately and rolls it in (not on mount)", () => {
    mockMotion(false);
    const { container, rerender } = render(<AnimatedNumber value={4} />);
    expect(container.textContent).toBe("4");
    expect(container.querySelector("[data-motion]")).toBeNull();
    rerender(<AnimatedNumber value={7} />);
    expect(container.textContent).toBe("7");
    expect(container.querySelector('[data-motion="roll"]')).not.toBeNull();
  });

  it("is static under reduced motion", () => {
    mockMotion(true);
    const { container, rerender } = render(<AnimatedNumber value={4} mode="count" />);
    rerender(<AnimatedNumber value={9} mode="count" />);
    expect(container.textContent).toBe("9");
  });
});

describe("useFlashOnChange", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("flags changes (alternating to restart the animation), never the first render", () => {
    mockMotion(false);
    const { result, rerender } = renderHook(({ v, enabled }) => useFlashOnChange(v, { enabled }), {
      initialProps: { v: 1, enabled: true },
    });
    expect(result.current).toEqual({});
    rerender({ v: 2, enabled: true });
    expect(result.current).toEqual({ "data-flash": "a" });
    rerender({ v: 3, enabled: true });
    expect(result.current).toEqual({ "data-flash": "b" });
    rerender({ v: 4, enabled: false });
    expect(result.current).toEqual({ "data-flash": "b" });
  });
});

describe("useListPresence", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const a = { id: "a" };
  const b = { id: "b" };
  const c = { id: "c" };

  it("animates inserts once, keeps removals inert until their exit ends", () => {
    mockMotion(false);
    const { result, rerender } = renderHook(({ items }) => useListPresence(items, (x) => x.id, {}), {
      initialProps: { items: [a, b] },
    });
    expect(result.current.map((e) => e.phase)).toEqual(["idle", "idle"]);
    rerender({ items: [a, c, b] });
    expect(result.current.map((e) => [e.key, e.phase])).toEqual([
      ["a", "idle"],
      ["c", "enter"],
      ["b", "idle"],
    ]);
    // A fresh array with the same elements is not a change (no replay).
    rerender({ items: [a, c, b].slice() });
    expect(result.current.find((e) => e.key === "c")?.props).toEqual({ "data-list-motion": "enter" });
    rerender({ items: [c, b] });
    expect(result.current.map((e) => [e.key, e.phase])).toEqual([
      ["a", "exit"],
      ["c", "enter"],
      ["b", "idle"],
    ]);
    expect(result.current[0].props).toMatchObject({ inert: true, "aria-hidden": true });
    act(() => vi.advanceTimersByTime(DURATION.toastExit));
    expect(result.current.map((e) => e.key)).toEqual(["c", "b"]);
  });

  it("does not animate when disabled or under reduced motion", () => {
    mockMotion(true);
    const { result, rerender } = renderHook(({ items }) => useListPresence(items, (x) => x.id), {
      initialProps: { items: [a] },
    });
    rerender({ items: [b] });
    expect(result.current.map((e) => [e.key, e.phase])).toEqual([["b", "idle"]]);
  });
});
