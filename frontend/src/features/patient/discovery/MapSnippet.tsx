"use client";

/* eslint-disable @next/next/no-img-element -- bundled OSM reference image, cropped in CSS */
import { useLayoutEffect, useRef, useState } from "react";
import { MapAttribution } from "@/components/ui/MapOverlays";
import { MapPin } from "@/components/ui/MapPin";
import { cx } from "@/lib/cx";
import { centerOn, fitPoints, MAP_SRC, toScreen, type Point, type Size } from "./map-geo";

/**
 * Static crop of the bundled OSM image (U04 location preview 28:3038 / 28:3534 and the
 * directions sheet). Centred on `center` at `scale`, or fitted to `route` (from → to) with a
 * dashed straight line. Always shows the OSM credit.
 */
export function MapSnippet({
  center,
  scale = 1,
  route,
  pinLabel,
  youLabel,
  label,
  className,
  attributionClassName,
}: {
  center: Point;
  scale?: number;
  route?: { from: Point; to: Point };
  pinLabel: string;
  youLabel?: string;
  label: string;
  className?: string;
  attributionClassName?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((s) => (s && s.w === r.width && s.h === r.height ? s : { w: r.width, h: r.height }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const view =
    size && size.w > 0
      ? route
        ? fitPoints([route.from, route.to], size, 48, 1)
        : centerOn(center, scale, size)
      : null;
  const pin = view ? toScreen(center, view) : null;
  const from = view && route ? toScreen(route.from, view) : null;
  const to = view && route ? toScreen(route.to, view) : null;

  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      className={cx("relative overflow-hidden bg-(--ml-bg-subtle)", className)}
    >
      {view && (
        <img
          src={MAP_SRC}
          alt=""
          draggable={false}
          className="pointer-events-none absolute top-0 left-0 max-w-none"
          style={{
            width: 1536 * view.scale,
            height: 1536 * view.scale,
            transform: `translate(${view.x}px, ${view.y}px)`,
          }}
        />
      )}
      {from && to && size && (
        <svg aria-hidden className="absolute inset-0" width={size.w} height={size.h}>
          <line
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            stroke="var(--ml-border-brand)"
            strokeWidth={3}
            strokeDasharray="6 5"
            strokeLinecap="round"
          />
        </svg>
      )}
      {from && youLabel && (
        <MapPin
          type="user"
          accessibleName={youLabel}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: from.x, top: from.y }}
        />
      )}
      {pin && (
        <MapPin
          type="selected"
          label={pinLabel}
          accessibleName={pinLabel}
          className="absolute -translate-x-1/2 -translate-y-full"
          style={{ left: pin.x, top: pin.y }}
        />
      )}
      <MapAttribution className={cx("absolute bottom-(--ml-space-8) left-[6px]", attributionClassName)} />
    </div>
  );
}
