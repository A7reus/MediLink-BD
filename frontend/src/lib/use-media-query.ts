"use client";

import { useSyncExternalStore } from "react";

/** Web composition breakpoint (conventions: patient web ≥ 1024). */
export const WEB_QUERY = "(min-width: 1024px)";

/**
 * Live `matchMedia` result. Static HTML and the hydration pass use `serverValue`, then the real
 * value; use it only for screens whose Figma mobile and web compositions are different trees.
 */
export function useMediaQuery(query: string, serverValue = false): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () =>
      typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query).matches : serverValue,
    () => serverValue,
  );
}
