"use client";

import { useLayoutEffect, type RefObject } from "react";

/**
 * Shared sliding indicator for single-choice navigation (SegmentedControl, Tabs, TabBar).
 *
 * Measures the element matching `targetSelector` inside `containerRef` and positions
 * `indicatorRef` over it with `transform` (no React state, no re-render). The container gets
 * `data-indicator="ready"` once the indicator is placed, so items can drop their own static
 * "selected" fill (`group-data-[indicator=ready]:…`): the static HTML and the first paint keep the
 * per-item styling and nothing flashes. The first placement never animates; later ones slide with
 * the `ml-indicator` utility (instant under reduced motion).
 *
 * `measure` picks the box inside the target to cover (default: the target itself).
 */
export function useSlidingIndicator(
  containerRef: RefObject<HTMLElement | null>,
  indicatorRef: RefObject<HTMLElement | null>,
  targetSelector: string | null,
  measure: (target: HTMLElement) => HTMLElement = (el) => el,
) {
  useLayoutEffect(() => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    if (!container || !indicator) return;
    const target = targetSelector ? container.querySelector<HTMLElement>(targetSelector) : null;
    if (!target) {
      indicator.style.opacity = "0";
      container.dataset.indicator = "none";
      return;
    }
    const place = () => {
      const box = measure(target);
      const c = container.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      if (b.width === 0 && b.height === 0) return; // hidden (e.g. display:none breakpoint)
      // Snap to device pixels so the indicator's edges stay as crisp as the static fill.
      const dpr = window.devicePixelRatio || 1;
      const snap = (v: number) => Math.round(v * dpr) / dpr;
      const x = snap(b.left - c.left - container.clientLeft + container.scrollLeft);
      const y = snap(b.top - c.top - container.clientTop + container.scrollTop);
      indicator.style.width = `${b.width}px`;
      indicator.style.height = `${b.height}px`;
      indicator.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      indicator.style.opacity = "1";
      container.dataset.indicator = "ready";
    };
    const wasPlaced = indicator.dataset.placed === "true";
    if (!wasPlaced) indicator.style.transitionProperty = "none";
    place();
    let raf = 0;
    if (!wasPlaced) {
      // Enable transitions only after the first placement has painted.
      raf = window.requestAnimationFrame(() => {
        raf = window.requestAnimationFrame(() => {
          indicator.style.transitionProperty = "";
          indicator.dataset.placed = "true";
        });
      });
    }
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    ro?.observe(container);
    ro?.observe(target);
    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
    };
    // `measure` is expected to be a stable module-level function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, indicatorRef, targetSelector]);
}
