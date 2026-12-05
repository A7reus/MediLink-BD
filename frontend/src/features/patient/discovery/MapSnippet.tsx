"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { GeoMap, type GeoMapHandle, type GeoMarker } from "@/components/map";
import { DEMO_ORIGIN, type LatLng } from "@/domain/geo";
import { useT } from "@/i18n";
import { cx } from "@/lib/cx";

/**
 * U04 live mini-map (28:3038 / 28:3534 location preview and the directions sheet): the pharmacy
 * pin and the demo "You" location on the shared `GeoMap`, framed to show both. It never traps
 * page scroll: until the user taps "Tap to move the map", a transparent shield sits over it so
 * wheel and touch gestures scroll the page. "Open in map" jumps to the U03 results map focused on
 * this pharmacy; the caption gives the aerial (straight-line) distance.
 */
export function MapSnippet({
  id,
  position,
  pinLabel,
  label,
  distance,
  openHref,
  className,
}: {
  id: string;
  position: LatLng;
  pinLabel: string;
  label: string;
  /** "≈ 3.2 km aerial" (straight-line, never a road distance). */
  distance?: string;
  /** U03 map focused on this pharmacy; omitted inside the directions sheet. */
  openHref?: string;
  className?: string;
}) {
  const t = useT();
  const [active, setActive] = useState(false);
  const markers = useMemo<GeoMarker[]>(
    () => [{ id, position, pin: "full", label: pinLabel, selectedLabel: pinLabel, accessibleName: pinLabel }],
    [id, position, pinLabel],
  );
  const frame = useCallback((h: GeoMapHandle) => h.fitBounds([position, DEMO_ORIGIN], 40), [position]);
  return (
    <div className="flex flex-col gap-(--ml-space-4)" data-testid="map-snippet">
      <div className={cx("relative isolate overflow-hidden", className)}>
        <div className="absolute inset-0">
          <GeoMap
            label={label}
            className="size-full"
            center={position}
            zoom={13}
            markers={markers}
            selectedId={id}
            cluster={false}
            controls={active ? { zoom: true, fit: false, recenter: false, locate: false } : false}
            onReady={frame}
          />
        </div>
        {!active && (
          <button
            type="button"
            data-testid="map-snippet-activate"
            onClick={() => setActive(true)}
            className="absolute inset-0 z-[1200] flex cursor-pointer items-end justify-end bg-transparent p-(--ml-space-8) pb-(--ml-space-24) outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--ml-border-focus)]"
          >
            <span className="shadow-ml-1 t-m-caption-strong flex items-center gap-(--ml-space-4) rounded-(--ml-radius-full) bg-(--ml-bg-base) px-(--ml-space-8) py-(--ml-space-4) text-(--ml-text-primary)">
              <Icon name="map" size={14} className="text-(--ml-icon-brand)" />
              {t("pmap.tapToMove")}
            </span>
          </button>
        )}
      </div>
      {(distance || openHref) && (
        <div className="flex items-center gap-(--ml-space-8)">
          {distance && (
            <p
              className="t-m-caption m-0 min-w-0 flex-1 text-(--ml-text-secondary)"
              data-testid="map-snippet-distance"
            >
              {distance}
            </p>
          )}
          {openHref && (
            <Link
              href={openHref}
              className="ml-press t-m-label-strong flex min-h-[44px] items-center gap-(--ml-space-4) rounded-(--ml-radius-sm) px-(--ml-space-8) text-(--ml-text-brand-strong) hover:underline"
            >
              <Icon name="map" size={16} className="text-(--ml-icon-brand)" />
              {t("pmap.openInMap")}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
