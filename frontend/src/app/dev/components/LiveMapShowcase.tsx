"use client";

import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Toggle } from "@/components/ui/Toggle";
import {
  DEMO_LOCATION,
  GeoMap,
  type GeoCircle,
  type GeoMapHandle,
  type GeoMarker,
  type GeoMoveEvent,
  type GeoZone,
} from "@/components/map";

/**
 * U2 live map engine demo: pins (full / partial / unavailable / hospital), a cluster, a radius
 * ring, a donor zone, all controls and the unavailable state. Fictional demo places around
 * JU / Savar; coordinates are approximate and hard-coded here only (real seed data lives in U3).
 */
const MARKERS: GeoMarker[] = [
  // Three pharmacies a few hundred metres apart → one cluster at the default zoom.
  {
    id: "ph-ju-gate",
    position: { lat: 23.8835, lng: 90.2695 },
    pin: "full",
    label: "40",
    selectedLabel: "JU Gate · 40",
    accessibleName: "JU Gate Pharmacy (demo), 40 tablets in stock",
  },
  {
    id: "ph-prantik",
    position: { lat: 23.8846, lng: 90.2712 },
    pin: "partial",
    label: "12",
    selectedLabel: "Prantik · 12",
    accessibleName: "Prantik Medicine Corner (demo), 12 of 20 tablets",
  },
  {
    id: "ph-campus",
    position: { lat: 23.8826, lng: 90.2722 },
    pin: "unavailable",
    label: "0",
    selectedLabel: "Campus · 0",
    accessibleName: "Campus Drug House (demo), out of stock",
  },
  {
    id: "ph-savar-bazar",
    position: { lat: 23.8487, lng: 90.2614 },
    pin: "full",
    label: "60",
    selectedLabel: "Savar Bazar · 60",
    accessibleName: "Savar Bazar Pharmacy (demo), 60 tablets in stock",
  },
  {
    id: "ph-nabinagar",
    position: { lat: 23.9006, lng: 90.2562 },
    pin: "partial",
    label: "8",
    selectedLabel: "Nabinagar · 8",
    accessibleName: "Nabinagar Health Store (demo), 8 of 20 tablets",
    muted: true,
  },
  {
    id: "fac-savar",
    position: { lat: 23.8606, lng: 90.2558 },
    pin: "hospital",
    accessibleName: "Savar Community Hospital (fictional demo facility)",
    clusterable: false,
  },
];

const CIRCLES: GeoCircle[] = [{ id: "radius", center: DEMO_LOCATION, radiusM: 2000, label: "2 km" }];
const ZONES: GeoZone[] = [
  { id: "zone-ashulia", center: { lat: 23.8935, lng: 90.3105 }, radiusM: 900, label: "6 donors (approx.)" },
];

export function LiveMapShowcase() {
  const mapRef = useRef<GeoMapHandle>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [lastMove, setLastMove] = useState<GeoMoveEvent | null>(null);
  const [searchVisible, setSearchVisible] = useState(false);
  const [searched, setSearched] = useState(0);
  const [disabled, setDisabled] = useState(false);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const selectedName = useMemo(() => MARKERS.find((m) => m.id === selected)?.accessibleName, [selected]);

  return (
    <div className="flex flex-col gap-(--ml-space-16)">
      <p className="t-d-body max-w-[720px] text-(--ml-text-secondary)">
        Real OpenStreetMap tiles (Leaflet). Pharmacies and the facility are fictional demo places. Drag, wheel
        or pinch to explore; the &ldquo;Search this area&rdquo; pill appears only after you move the map.
      </p>
      <div className="flex flex-col gap-(--ml-space-16) lg:flex-row">
        <GeoMap
          ref={mapRef}
          label="Live map demo"
          className="h-[440px] w-full rounded-(--ml-radius-md) border border-(--ml-border-default) lg:flex-1"
          center={DEMO_LOCATION}
          zoom={13}
          markers={MARKERS}
          selectedId={selected}
          onSelect={setSelected}
          circles={CIRCLES}
          zones={ZONES}
          persistKey="dev-showcase"
          staticFallback
          forceUnavailable={disabled ? "disabled" : null}
          onUnavailable={(r) => setUnavailable(r)}
          onAvailable={() => setUnavailable(null)}
          onMoveEnd={(e) => {
            setLastMove(e);
            if (e.userInitiated) setSearchVisible(true);
          }}
          searchArea={{
            visible: searchVisible,
            onClick: () => {
              setSearchVisible(false);
              setSearched((n) => n + 1);
            },
          }}
        />
        <div className="flex flex-col gap-(--ml-space-12) lg:w-[320px]">
          <p className="t-m-label-strong text-(--ml-text-primary)">Equivalent list</p>
          {unavailable && (
            <p role="status" className="t-m-caption text-(--ml-status-warning-fg)">
              Map unavailable ({unavailable}) — showing list
            </p>
          )}
          <ul className="flex flex-col gap-(--ml-space-4)">
            {MARKERS.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  aria-pressed={selected === m.id}
                  onClick={() => {
                    setSelected(m.id);
                    mapRef.current?.flyTo(m.position, 16);
                  }}
                  className="t-m-caption w-full cursor-pointer rounded-(--ml-radius-sm) border border-(--ml-border-default) px-(--ml-space-8) py-(--ml-space-8) text-left text-(--ml-text-primary) aria-pressed:border-(--ml-border-brand) aria-pressed:bg-(--ml-bg-subtle)"
                >
                  {m.accessibleName}
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-(--ml-space-8)">
            <Button
              variant="secondary"
              size="compact"
              onClick={() => mapRef.current?.fitBounds(MARKERS.map((m) => m.position))}
            >
              Fit via handle
            </Button>
            <Button variant="quiet" size="compact" onClick={() => setSelected(null)}>
              Clear selection
            </Button>
          </div>
          <Toggle
            checked={disabled}
            onChange={setDisabled}
            label="Show unavailable state (labelled static fallback)"
          />
          <dl className="t-m-caption grid grid-cols-[auto_1fr] gap-x-(--ml-space-8) text-(--ml-text-secondary)">
            <dt>Selected</dt>
            <dd data-testid="map-selected">{selectedName ?? "none"}</dd>
            <dt>Zoom</dt>
            <dd data-testid="map-zoom">{lastMove ? lastMove.zoom : "13"}</dd>
            <dt>Center</dt>
            <dd data-testid="map-center">
              {lastMove
                ? `${lastMove.center.lat.toFixed(4)}, ${lastMove.center.lng.toFixed(4)}`
                : `${DEMO_LOCATION.lat.toFixed(4)}, ${DEMO_LOCATION.lng.toFixed(4)}`}
            </dd>
            <dt>Last move</dt>
            <dd data-testid="map-move-source">
              {lastMove ? (lastMove.userInitiated ? "user" : "programmatic") : "—"}
            </dd>
            <dt>Area searches</dt>
            <dd data-testid="map-searches">{searched}</dd>
          </dl>
        </div>
      </div>
    </div>
  );
}
