"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  GeoMap,
  type GeoCircle,
  type GeoMapHandle,
  type GeoMarker,
  type GeoZone,
  type Insets,
  type LatLng,
} from "@/components/map";
import type { DonorAreaCluster } from "@/domain/blood/blood";
import { radiusBounds } from "@/domain/geo";
import { cx } from "@/lib/cx";
import { zoneRadiusM } from "./match-demo";

const FACILITY_ID = "facility";

/** Ring corners for `fitBounds`, so the whole search area is in view. */
function ringPoints(center: LatLng, km: number): LatLng[] {
  const b = radiusBounds(center, km);
  return [
    { lat: b.south, lng: b.west },
    { lat: b.north, lng: b.east },
  ];
}

/**
 * U08 live map (U5): the request's fictional facility with a hospital pin, the search radius as a
 * `GeoCircle` centred on it, and donor aggregates as coarse `GeoZone` cells with a count label.
 * Individual donors and routes are never drawn. The camera fits the ring when the radius
 * changes (an intentional action); moves are instant under reduced motion (engine default).
 */
export function MatchMap({
  facility,
  facilityName,
  facilityLabel,
  radiusKm,
  ringLabel,
  showRing,
  pulse,
  meet,
  meetLabel,
  zones,
  zoneLabel,
  dimmed = false,
  live = true,
  label,
  padding,
  className,
  children,
}: {
  facility: LatLng;
  facilityName: string;
  /** Pin accessible name. */
  facilityLabel: string;
  radiusKm: number;
  /** Localised ring label, e.g. "5 km" / "৫ কিমি". */
  ringLabel: string;
  showRing: boolean;
  /** Calm expanding pulse inside the ring while searching. */
  pulse: boolean;
  /** Matching succeeded: highlight the meeting facility. */
  meet: boolean;
  meetLabel: string;
  zones: DonorAreaCluster[] | null;
  zoneLabel: (n: number) => string;
  dimmed?: boolean;
  /** Mount the live map (false for the layout that is hidden at this width). */
  live?: boolean;
  label: string;
  padding?: Partial<Insets>;
  className?: string;
  children?: ReactNode;
}) {
  const ref = useRef<GeoMapHandle>(null);
  const markers = useMemo<GeoMarker[]>(
    () => [
      {
        id: FACILITY_ID,
        position: facility,
        pin: "hospital",
        label: meet ? meetLabel : undefined,
        selectedLabel: `${meetLabel} · ${facilityName}`,
        accessibleName: facilityLabel,
        clusterable: false,
      },
    ],
    [facility, facilityName, facilityLabel, meet, meetLabel],
  );
  const circles = useMemo<GeoCircle[]>(
    () =>
      showRing ? [{ id: "search", center: facility, radiusM: radiusKm * 1000, label: ringLabel, pulse }] : [],
    [showRing, facility, radiusKm, ringLabel, pulse],
  );
  const geoZones = useMemo<GeoZone[]>(
    () =>
      (zones ?? []).map((z) => ({
        id: z.areaId,
        label: zoneLabel(z.count),
        center: z.geo,
        radiusM: zoneRadiusM(z.count, radiusKm),
      })),
    [zones, zoneLabel, radiusKm],
  );

  // Fit the ring when the radius changes (intentional). The first fit happens in onReady.
  const fitted = useRef<number | null>(null);
  useEffect(() => {
    if (fitted.current === radiusKm) return;
    const first = fitted.current === null;
    fitted.current = radiusKm;
    if (!first) ref.current?.fitBounds(ringPoints(facility, radiusKm));
  }, [radiusKm, facility]);

  return (
    <div
      data-testid="match-map"
      data-radius={radiusKm}
      data-scanning={pulse ? "true" : "false"}
      data-meet={meet ? "true" : "false"}
      className={cx("relative overflow-hidden bg-(--ml-bg-subtle)", className)}
    >
      {live && (
        <GeoMap
          ref={ref}
          label={label}
          className="h-full w-full"
          center={facility}
          zoom={radiusKm <= 2 ? 14 : radiusKm <= 5 ? 13 : radiusKm <= 10 ? 12 : 11}
          markers={markers}
          selectedId={meet ? FACILITY_ID : null}
          cluster={false}
          circles={circles}
          zones={geoZones}
          padding={padding}
          controls={{ zoom: true, fit: false, recenter: false, locate: false }}
          showLocation={false}
          onReady={(h) => h.fitBounds(ringPoints(facility, radiusKm))}
        />
      )}
      {dimmed && (
        <span aria-hidden className="pointer-events-none absolute inset-0 z-[500] bg-(--ml-bg-base)/25" />
      )}
      {children}
    </div>
  );
}
