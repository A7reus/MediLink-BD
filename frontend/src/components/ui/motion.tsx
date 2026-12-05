"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import { cubicBezier, DURATION, EASING_POINTS, useReducedMotion } from "@/lib/motion";

/* -------------------------------------------------------------------------------------------
 * AnimatedNumber
 * ----------------------------------------------------------------------------------------- */

export type AnimatedNumberProps = {
  value: number;
  /** Formats the (possibly fractional, in `count` mode) value; default rounds to an integer. */
  format?: (n: number) => string;
  /**
   * `roll` (default): the DOM text is the new value at once and rolls up into place — safe for
   * tests and assistive tech. `count`: the visible digits tween from the old value (KPIs, charts);
   * the final value is also rendered for screen readers.
   */
  mode?: "roll" | "count";
  /** Tween length for `count` (ms). */
  duration?: number;
  /** Set false to change without motion, e.g. `enabled={hydrated}` so the load-time swap from
   * seed to persisted state does not animate. */
  enabled?: boolean;
  className?: string;
};

const defaultFormat = (n: number) => String(Math.round(n));

/** Value change for numbers (stock counts, totals, KPIs). Instant under reduced motion. */
export function AnimatedNumber({
  value,
  format = defaultFormat,
  mode = "roll",
  duration = DURATION.data,
  enabled = true,
  className,
}: AnimatedNumberProps) {
  const reduced = useReducedMotion();
  const still = reduced || !enabled;

  // roll: count changes (derived state) and key the inner span so each change re-animates.
  const [prev, setPrev] = useState(value);
  const [changes, setChanges] = useState(0);
  if (value !== prev) {
    setPrev(value);
    if (!still) setChanges((c) => c + 1);
  }

  // count: rAF tween of the displayed value.
  const [display, setDisplay] = useState(value);
  const shownRef = useRef(value);
  useEffect(() => {
    if (mode !== "count" || still) {
      shownRef.current = value;
      return;
    }
    const from = shownRef.current;
    if (from === value) return;
    const ease = cubicBezier(EASING_POINTS.out);
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const v = from + (value - from) * ease(p);
      shownRef.current = v;
      setDisplay(v);
      if (p < 1) raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [value, mode, still, duration]);

  if (mode === "count") {
    if (still) return <span className={cx("tabular-nums", className)}>{format(value)}</span>;
    return (
      <span className={cx("tabular-nums", className)}>
        <span aria-hidden>{format(display)}</span>
        <span className="sr-only">{format(value)}</span>
      </span>
    );
  }
  return (
    <span className={cx("inline-flex tabular-nums", className)}>
      <span key={changes} data-motion={changes > 0 && !still ? "roll" : undefined}>
        {format(value)}
      </span>
    </span>
  );
}

/* -------------------------------------------------------------------------------------------
 * useFlashOnChange
 * ----------------------------------------------------------------------------------------- */

/**
 * Short highlight when `value` changes (not on mount). Spread the result on the cell / element:
 * `<td {...useFlashOnChange(row.available, { enabled: hydrated })}>`. The highlight is an
 * overlay (`::after`, opacity only) so the text and layout never move; the element becomes
 * `position: relative` and must not use its own `::after`. Static under reduced motion.
 */
export function useFlashOnChange(
  value: unknown,
  { enabled = true }: { enabled?: boolean } = {},
): { "data-flash"?: "a" | "b" } {
  const reduced = useReducedMotion();
  const [prev, setPrev] = useState(value);
  const [tick, setTick] = useState(0);
  if (!Object.is(value, prev)) {
    setPrev(value);
    if (enabled && !reduced) setTick((t) => t + 1);
  }
  if (tick === 0) return {};
  return { "data-flash": tick % 2 === 1 ? "a" : "b" };
}

/* -------------------------------------------------------------------------------------------
 * useListPresence
 * ----------------------------------------------------------------------------------------- */

export type ListPhase = "idle" | "enter" | "exit";

export type ListPresenceEntry<T> = {
  key: string;
  item: T;
  phase: ListPhase;
  /** Spread on the row element (stable `key` = `entry.key`). */
  props: {
    "data-list-motion"?: "enter" | "exit";
    inert?: boolean;
    "aria-hidden"?: boolean;
  };
};

type Entry<T> = { key: string; item: T; phase: ListPhase };

function sameItems<T>(a: readonly T[], b: readonly T[]) {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

function merge<T>(prev: Entry<T>[], items: readonly T[], getKey: (item: T) => string, animate: boolean) {
  const before = new Map(prev.map((e) => [e.key, e]));
  const next: Entry<T>[] = items.map((item) => {
    const key = getKey(item);
    const old = before.get(key);
    const phase: ListPhase = !old ? (animate ? "enter" : "idle") : old.phase === "exit" ? "enter" : old.phase;
    return { key, item, phase };
  });
  if (!animate) return next;
  const live = new Set(next.map((e) => e.key));
  // Keep removed rows (as exits) next to the row that preceded them.
  prev.forEach((e, i) => {
    if (live.has(e.key)) return;
    const anchor = i > 0 ? prev[i - 1].key : null;
    const at = anchor ? next.findIndex((x) => x.key === anchor) + 1 : 0;
    next.splice(at, 0, { ...e, phase: "exit" });
  });
  return next;
}

/**
 * List insert / remove helper with stable keys. Rows present on mount never animate; later
 * inserts rise in once (no stagger, nothing replays on re-render); removals fade out inert for
 * `DURATION.toastExit` before leaving the DOM. Pass `enabled: false` for changes that should not
 * animate (filter or sort switches, hydration). Under reduced motion rows simply appear / go.
 *
 * ```tsx
 * const rows = useListPresence(orders, (o) => o.id, { enabled: hydrated });
 * rows.map(({ key, item, props }) => <li key={key} {...props}>…</li>)
 * ```
 * Items are compared element-by-element, so passing a freshly filtered array each render is fine.
 */
export function useListPresence<T>(
  items: readonly T[],
  getKey: (item: T) => string,
  { enabled = true, exitMs = DURATION.toastExit }: { enabled?: boolean; exitMs?: number } = {},
): ListPresenceEntry<T>[] {
  const reduced = useReducedMotion();
  const animate = enabled && !reduced;
  const [prevItems, setPrevItems] = useState(items);
  const [entries, setEntries] = useState<Entry<T>[]>(() =>
    items.map((item) => ({ key: getKey(item), item, phase: "idle" })),
  );
  if (!sameItems(items, prevItems)) {
    setPrevItems(items);
    setEntries((prev) => merge(prev, items, getKey, animate));
  }
  const exiting = entries.some((e) => e.phase === "exit");
  useEffect(() => {
    if (!exiting) return;
    const id = window.setTimeout(() => setEntries((prev) => prev.filter((e) => e.phase !== "exit")), exitMs);
    return () => window.clearTimeout(id);
  }, [exiting, entries, exitMs]);

  const list: Entry<T>[] = reduced
    ? items.map((item) => ({ key: getKey(item), item, phase: "idle" }))
    : entries;
  return list.map((e) => ({
    ...e,
    props:
      e.phase === "idle"
        ? {}
        : e.phase === "enter"
          ? { "data-list-motion": "enter" }
          : { "data-list-motion": "exit", inert: true, "aria-hidden": true },
  }));
}
