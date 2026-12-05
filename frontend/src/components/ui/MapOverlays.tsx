"use client";

import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";
import { SegmentedControl } from "./SegmentedControl";

/** Figma 16:1244 "Map Attribution" — mandatory OSM credit, bottom-left, never covered by sheets. */
export function MapAttribution({ className }: { className?: string }) {
  return (
    <div
      className={cx(
        "inline-flex rounded-(--ml-radius-xs) bg-(--ml-bg-base) px-[6px] py-(--ml-space-2)",
        className,
      )}
    >
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
        className="t-m-caption whitespace-nowrap text-(--ml-text-secondary) no-underline hover:underline"
      >
        © OpenStreetMap contributors
      </a>
    </div>
  );
}

/** Figma 16:1241 "Map Controls" — zoom in / out + recenter (40px cells, Elevation/2). */
export function MapControls({
  onZoomIn,
  onZoomOut,
  onRecenter,
  labels,
  className,
}: {
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onRecenter?: () => void;
  /** Localised accessible names (defaults are English). */
  labels?: { group?: string; zoomIn?: string; zoomOut?: string; recenter?: string };
  className?: string;
}) {
  const cells: Array<{ icon: IconName; label: string; onClick?: () => void }> = [
    { icon: "plus", label: labels?.zoomIn ?? "Zoom in", onClick: onZoomIn },
    { icon: "minus", label: labels?.zoomOut ?? "Zoom out", onClick: onZoomOut },
    { icon: "recenter", label: labels?.recenter ?? "Recenter on my location", onClick: onRecenter },
  ];
  return (
    <div
      role="group"
      aria-label={labels?.group ?? "Map controls"}
      className={cx(
        "shadow-ml-2 inline-flex flex-col overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-default) bg-(--ml-bg-base)",
        className,
      )}
    >
      {cells.map((c, i) => (
        <button
          key={c.icon}
          type="button"
          aria-label={c.label}
          title={c.label}
          onClick={c.onClick}
          className={cx(
            "flex size-[40px] cursor-pointer items-center justify-center text-(--ml-icon-primary) hover:bg-(--ml-bg-subtle)",
            i < cells.length - 1 && "border-b border-(--ml-border-default)",
          )}
        >
          <Icon name={c.icon} size={20} />
        </button>
      ))}
    </div>
  );
}

/** Figma 16:1260 "Map List Toggle" — list is the accessible equivalent of the map. */
export function MapListToggle({
  value,
  onChange,
  className,
}: {
  value: "list" | "map";
  onChange: (v: "list" | "map") => void;
  className?: string;
}) {
  return (
    <SegmentedControl
      aria-label="Results view"
      value={value}
      onChange={onChange}
      className={className}
      options={[
        { value: "list", label: "List", icon: "list" },
        { value: "map", label: "Map", icon: "map" },
      ]}
    />
  );
}

/**
 * Figma 16:1228 "Radius Ring" — search / matching radius (dashed brand ring, 6% brand fill).
 * Size it proportionally to the map scale; the label states the radius.
 */
export function RadiusRing({
  label,
  size = 240,
  className,
}: {
  label: string;
  size?: number;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={`Search radius ${label}`}
      style={{ width: size, height: size }}
      className={cx(
        "flex flex-col items-center rounded-(--ml-radius-full) border-[1.5px] border-dashed border-(--ml-border-brand) bg-(--ml-bg-brand)/6",
        className,
      )}
    >
      <span className="t-m-caption-strong -translate-y-1/2 rounded-(--ml-radius-xs) border border-(--ml-border-brand) bg-(--ml-bg-base) px-[6px] py-(--ml-space-2) whitespace-nowrap text-(--ml-text-brand-strong)">
        {label}
      </span>
    </div>
  );
}

/**
 * Figma 16:1224 "Donor Zone" — aggregate, approximate donor density area
 * (never individual or exact donor positions).
 */
export function DonorZone({
  label,
  size = 96,
  className,
}: {
  label: string;
  size?: number;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={`Approximate donor area: ${label}`}
      style={{ width: size, height: size }}
      className={cx(
        "flex items-center justify-center rounded-(--ml-radius-full) border border-dashed border-(--ml-status-critical-fg) bg-(--ml-status-critical-fg)/10",
        className,
      )}
    >
      <span className="shadow-ml-1 t-m-caption-strong rounded-(--ml-radius-xs) bg-(--ml-bg-base) px-[6px] py-[3px] whitespace-nowrap text-(--ml-text-primary)">
        {label}
      </span>
    </div>
  );
}
