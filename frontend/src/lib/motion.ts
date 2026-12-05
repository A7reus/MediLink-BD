import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * Motion tokens (UX upgrade U1). The CSS custom properties in `src/app/globals.css`
 * (`--ml-dur-*`, `--ml-ease-*`) are the source for CSS; these constants mirror them for JS
 * (timers that unmount after an exit animation, rAF tweens, map camera moves).
 *
 * | Interaction                         | Token                     |
 * |-------------------------------------|---------------------------|
 * | Press / hover / focus feedback      | `press` 120               |
 * | Toggle, chip, segment, tab          | `select` 180              |
 * | Card, inline panel                  | `card` 220                |
 * | Toast (in / out)                    | `toast` 220 / `toastExit` 160 |
 * | Route / content transition          | `route` 240               |
 * | Sheet, drawer (in / out)            | `sheet` 300 / `sheetExit` 220 |
 * | Dialog (in / out)                   | `dialog` 240 / `dialogExit` 160 |
 * | Intentional map camera move         | `camera` 500              |
 * | Data / chart value change           | `data` 300                |
 */
export const DURATION = {
  press: 120,
  select: 180,
  card: 220,
  toast: 220,
  toastExit: 160,
  route: 240,
  sheet: 300,
  sheetExit: 220,
  dialog: 240,
  dialogExit: 160,
  camera: 500,
  data: 300,
} as const;

export type DurationToken = keyof typeof DURATION;

/** Cubic-bezier control points (for JS easing) and the matching CSS strings. */
export const EASING_POINTS = {
  /** Entrances. */
  out: [0.2, 0, 0, 1],
  /** Exits. */
  in: [0.4, 0, 1, 1],
  /** Layout / position changes. */
  inOut: [0.4, 0, 0.2, 1],
  /** Restrained spring for sheets and direct manipulation (no overshoot). */
  spring: [0.32, 0.72, 0, 1],
} as const;

export type EasingToken = keyof typeof EASING_POINTS;

export const EASING: Record<EasingToken, string> = {
  out: "cubic-bezier(0.2, 0, 0, 1)",
  in: "cubic-bezier(0.4, 0, 1, 1)",
  inOut: "cubic-bezier(0.4, 0, 0.2, 1)",
  spring: "cubic-bezier(0.32, 0.72, 0, 1)",
};

/** CSS variable names, e.g. `style={{ transitionDuration: cssVar.dur("select") }}`. */
export const cssVar = {
  dur: (t: DurationToken) => `var(--ml-dur-${t.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)})`,
  ease: (t: EasingToken) => `var(--ml-ease-${t === "inOut" ? "in-out" : t})`,
};

/** Evaluates a CSS cubic-bezier at progress `x` (0–1); used by rAF tweens. */
export function cubicBezier([x1, y1, x2, y2]: readonly [number, number, number, number]) {
  const sample = (a: number, b: number, t: number) =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  return (x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    // Bisection on t for x(t) = x; 20 steps is far below a pixel of error.
    let lo = 0;
    let hi = 1;
    let t = x;
    for (let i = 0; i < 20; i++) {
      t = (lo + hi) / 2;
      if (sample(x1, x2, t) < x) lo = t;
      else hi = t;
    }
    return sample(y1, y2, t);
  };
}

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * True when the user asked for reduced motion. Outside a browser (no `matchMedia`, e.g. jsdom
 * unit tests) motion is treated as reduced, so exits unmount immediately and values never tween.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function subscribe(onChange: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/**
 * Live `prefers-reduced-motion` for JS-driven motion (tweens, exit timers, map camera
 * `animate: false`). Static HTML and the hydration pass report `false`; CSS handles that frame.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}

export type PresenceState = "open" | "closed";

/**
 * Keeps a value rendered while its exit animation plays. Pass the value (or `true`) while it
 * should show and `null` / `false` to hide it; while closing, `value` is the last shown value and
 * `state` is `"closed"` — render it `inert` with `data-state="closed"` so it is neither focusable
 * nor interactive. Under reduced motion it unmounts at once.
 *
 * ```tsx
 * const toast = usePresence(current, DURATION.toastExit);
 * {toast.value && <Toast data-state={toast.state} inert={toast.state === "closed"} … />}
 * ```
 */
export function usePresence<T>(
  value: T | null | undefined | false,
  exitMs: number,
): { value: T | null; state: PresenceState; present: boolean } {
  const reduced = useReducedMotion();
  const live = value === null || value === undefined || value === false ? null : value;
  const [kept, setKept] = useState<T | null>(live);
  const [prev, setPrev] = useState<T | null>(live);
  // Derived state: remember the latest shown value (React's "store info from previous renders").
  if (live !== prev) {
    setPrev(live);
    if (live !== null) setKept(live);
  }
  const closing = live === null && kept !== null;
  useEffect(() => {
    if (!closing) return;
    const id = window.setTimeout(() => setKept(null), reduced ? 0 : exitMs);
    return () => window.clearTimeout(id);
  }, [closing, reduced, exitMs]);
  const shown = live ?? (reduced ? null : kept);
  return { value: shown, state: live !== null ? "open" : "closed", present: shown !== null };
}
