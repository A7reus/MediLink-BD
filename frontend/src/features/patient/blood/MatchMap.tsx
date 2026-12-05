"use client";

/* eslint-disable @next/next/no-img-element -- bundled OSM reference image, cropped in CSS */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { DonorZone, MapAttribution, MapControls, RadiusRing } from "@/components/ui/MapOverlays";
import { MapPin } from "@/components/ui/MapPin";
import type { Donor } from "@/domain/types";
import { cx } from "@/lib/cx";
import { centerOn, MAP_SRC, PX_PER_KM, toScreen, type Point, type Size } from "../discovery/map-geo";

/**
 * Approximate zone centres around the facility, in source-image px, measured from the Figma
 * crops (mobile 22:841 at 0.75, web 23:749 at 0.9 — the two layouts place the zones slightly
 * differently). Zones are aggregate areas — never individual donor positions.
 */
export const ZONE_OFFSET_MOBILE: Record<Donor["zone"], Point> = {
  north: { x: -113, y: -107 },
  east: { x: 137, y: -49 },
  south: { x: 48, y: 144 },
  west: { x: -165, y: 45 },
};
export const ZONE_OFFSET_WEB: Record<Donor["zone"], Point> = {
  north: { x: -122, y: -134 },
  east: { x: 156, y: -68 },
  south: { x: 44, y: 177 },
  west: { x: -165, y: 45 },
};
const zoneSize = (n: number) => Math.min(150, 93 + (n - 1) * 18);
/** Figma pulse rings (Smart Animate; static here, as with reduced motion). */
const PULSE = [400, 225];

export function MatchMap({
  center,
  scale,
  focusY,
  ringKm,
  ringLabel,
  pulse,
  zones,
  zoneLabel,
  zoneOffsets = ZONE_OFFSET_MOBILE,
  dimmed = false,
  label,
  pinLabel,
  controlLabels,
  className,
  controlsClassName,
  attributionClassName,
  children,
}: {
  center: Point;
  /** Display scale (Figma: 0.75 mobile, 0.9 web). */
  scale: number;
  /** Vertical position of the facility pin as a fraction of the map height. */
  focusY: number;
  ringKm: number | null;
  ringLabel?: string;
  pulse: boolean;
  zones: Record<Donor["zone"], number> | null;
  zoneLabel: (n: number) => string;
  /** Zone centres relative to the facility (source px). */
  zoneOffsets?: Record<Donor["zone"], Point>;
  /** Washes the map out once the request is closed (web 23:1444). */
  dimmed?: boolean;
  label: string;
  pinLabel: string;
  controlLabels: { group: string; zoomIn: string; zoomOut: string; recenter: string };
  className?: string;
  controlsClassName?: string;
  attributionClassName?: string;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [zoom, setZoom] = useState(0);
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

  const s = scale * Math.pow(1.25, zoom);
  const view = size && size.w > 0 ? centerOn(center, s, size, { x: size.w / 2, y: size.h * focusY }) : null;
  const at = (p: Point) => (view ? toScreen(p, view) : { x: 0, y: 0 });
  const place = (p: Point) => {
    const q = at(p);
    return { left: q.x, top: q.y, transform: "translate(-50%, -50%)" } as const;
  };
  const pin = at(center);

  return (
    <div
      ref={ref}
      role="region"
      aria-label={label}
      data-testid="match-map"
      className={cx("relative overflow-hidden bg-(--ml-bg-subtle)", className)}
    >
      {view && (
        <>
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
          {dimmed && (
            <span aria-hidden className="pointer-events-none absolute inset-0 bg-(--ml-bg-base)/45" />
          )}
          {ringKm !== null && (
            <div className="pointer-events-none absolute" style={place(center)} data-testid="match-ring">
              <RadiusRing label={ringLabel ?? `${ringKm} km`} size={2 * ringKm * PX_PER_KM * view.scale} />
            </div>
          )}
          {pulse &&
            PULSE.map((d) => (
              <span
                key={d}
                aria-hidden
                className="pointer-events-none absolute rounded-(--ml-radius-full) bg-(--ml-bg-brand)/12"
                style={{ ...place(center), width: d * view.scale, height: d * view.scale }}
              />
            ))}
          {zones &&
            (Object.keys(zoneOffsets) as Donor["zone"][]).map((z) =>
              zones[z] > 0 ? (
                <div
                  key={z}
                  data-testid={`zone-${z}`}
                  className="absolute"
                  style={place({ x: center.x + zoneOffsets[z].x, y: center.y + zoneOffsets[z].y })}
                >
                  <DonorZone label={zoneLabel(zones[z])} size={zoneSize(zones[z]) * view.scale} />
                </div>
              ) : null,
            )}
          <MapPin
            type="hospital"
            accessibleName={pinLabel}
            className="absolute"
            style={{ left: pin.x, top: pin.y, transform: "translate(-50%, -50%)" }}
          />
        </>
      )}
      {children}
      <MapControls
        labels={controlLabels}
        onZoomIn={() => setZoom((z) => Math.min(3, z + 1))}
        onZoomOut={() => setZoom((z) => Math.max(-2, z - 1))}
        onRecenter={() => setZoom(0)}
        className={cx("absolute", controlsClassName)}
      />
      <MapAttribution className={cx("absolute left-(--ml-space-8)", attributionClassName)} />
    </div>
  );
}
