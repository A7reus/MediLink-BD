"use client";

import { memo, useMemo, type ReactNode, type Ref } from "react";
import {
  GeoMap,
  type GeoCircle,
  type GeoMapHandle,
  type GeoMarker,
  type GeoMoveEvent,
  type GeoUnavailableReason,
  type Insets,
} from "@/components/map";
import { DEMO_ORIGIN } from "@/domain/geo";
import { useT } from "@/i18n";
import { cx } from "@/lib/cx";

/** Persisted camera key: list ⇄ map switches and back from U04 reopen the same view. */
export const RESULTS_MAP_KEY = "patient-results";

/**
 * U03 live results map (20:609 mobile, 21:553 web) on the shared `GeoMap` engine: Figma pins
 * (full / partial / unavailable / selected differ by silhouette, icon and text, not colour only),
 * clustering at low zoom, the search-radius ring(s) around the demo patient, zoom / fit / recenter
 * controls and the always-visible OSM credit. Selection never navigates: the screen shows a
 * preview with an explicit CTA. `markers` must be memoised by the caller (the map is never
 * recreated; only changed pins re-render).
 */
export const ResultsMap = memo(function ResultsMap({
  mapRef,
  markers,
  selectedId,
  onSelect,
  radiusKm,
  expandedFromKm,
  label,
  padding,
  attributionOffset,
  searchArea,
  onMoveEnd,
  onReady,
  onUnavailable,
  className,
  children,
}: {
  mapRef?: Ref<GeoMapHandle>;
  markers: readonly GeoMarker[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  radiusKm: number;
  expandedFromKm: number | null;
  label: string;
  padding?: Partial<Insets>;
  attributionOffset?: number;
  searchArea?: { visible: boolean; onClick: () => void };
  onMoveEnd?: (e: GeoMoveEvent) => void;
  onReady?: (h: GeoMapHandle) => void;
  onUnavailable?: (reason: GeoUnavailableReason) => void;
  /** Overlays drawn above the map (legend, top bar, preview card, sheet). */
  children?: ReactNode;
  className?: string;
}) {
  const t = useT();
  const circles = useMemo<GeoCircle[]>(() => {
    const ring = (km: number, expanded: boolean): GeoCircle => ({
      id: `r-${km}-${expanded}`,
      center: DEMO_ORIGIN,
      radiusM: km * 1000,
      label: expanded ? t("results.ringExpanded", { km }) : t("results.ring", { km }),
    });
    return expandedFromKm !== null
      ? [ring(radiusKm, true), ring(expandedFromKm, false)]
      : [ring(radiusKm, false)];
  }, [t, radiusKm, expandedFromKm]);

  return (
    <div className={cx("relative isolate overflow-hidden", className)} data-testid="results-map">
      <div className="absolute inset-0">
        <GeoMap
          ref={mapRef}
          label={label}
          className="size-full"
          center={DEMO_ORIGIN}
          zoom={13}
          markers={markers}
          selectedId={selectedId}
          onSelect={onSelect}
          circles={circles}
          padding={padding}
          attributionOffset={attributionOffset}
          controls={{ zoom: true, fit: true, recenter: true, locate: false }}
          searchArea={searchArea}
          onMoveEnd={onMoveEnd}
          onReady={onReady}
          onUnavailable={onUnavailable}
          persistKey={RESULTS_MAP_KEY}
        />
      </div>
      {children}
    </div>
  );
});
