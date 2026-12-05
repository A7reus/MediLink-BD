"use client";

/**
 * Leaflet implementation behind `GeoMap` — loaded lazily, client-only (never import directly).
 * A thin hook around plain Leaflet: one `L.Map` per mount (Strict Mode safe: the effect's
 * cleanup calls `map.remove()`), pins/clusters rendered by React into a dedicated pane.
 */
import "leaflet/dist/leaflet.css";
import "./geo-map.css";
import L from "leaflet";
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "@/components/icons/Icon";
import { MapPin } from "@/components/ui/MapPin";
import { useT } from "@/i18n";
import { cx } from "@/lib/cx";
import { createClusterIndex, type ClusterItem } from "./cluster";
import {
  DEFAULT_ZOOM,
  DEMO_LOCATION,
  MIN_ZOOM,
  OSM_COPYRIGHT_URL,
  addInsets,
  boundsOfPoints,
  clampZoom,
  classifyFix,
  classifyGeoError,
  ensureMinSpan,
  fitInsetsToSize,
  normalizeInsets,
  offsetNorth,
  paddedCenterShift,
  resolveTileConfig,
  type GeoBounds,
  type Insets,
  type LatLng,
  type LocateStatus,
} from "./geo";
import type { GeoCamera, GeoMapHandle, GeoMapProps, GeoMarker } from "./types";

export type GeoMapClientProps = Omit<
  GeoMapProps,
  "ref" | "className" | "staticFallback" | "onUnavailable" | "onAvailable" | "forceUnavailable"
> & { handleRef?: Ref<GeoMapHandle>; onLoadFailed?: () => void };

const TILE = resolveTileConfig({
  url: process.env.NEXT_PUBLIC_MAP_TILE_URL,
  attribution: process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION,
});

/** Camera remembered per `persistKey` across unmount/remount (module scope, per page load). */
const cameraMemory = new Map<string, GeoCamera>();

const FLY_SECONDS = 0.6;
/** Show the tile banner after this many failed tiles, or after a load pass with any failure. */
const TILE_ERROR_THRESHOLD = 3;

function reducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function toLatLng(p: LatLng): L.LatLngExpression {
  return [p.lat, p.lng];
}

function cameraOf(map: L.Map): GeoCamera {
  const c = map.getCenter();
  return { center: { lat: c.lat, lng: c.lng }, zoom: map.getZoom() };
}

function boundsOf(map: L.Map): GeoBounds {
  const b = map.getBounds();
  return { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() };
}

type Here = { position: LatLng; source: "demo" | "device" };
type LocState = LocateStatus | "locating" | null;

const LOC_MESSAGE: Record<LocateStatus, Parameters<ReturnType<typeof useT>>[0]> = {
  ok: "geoMap.locOk",
  outside: "geoMap.locOutside",
  denied: "geoMap.locDenied",
  unavailable: "geoMap.locUnavailable",
  timeout: "geoMap.locTimeout",
  unsupported: "geoMap.locUnsupported",
};

export function GeoMapClient(props: GeoMapClientProps) {
  const t = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tilesRef = useRef<L.TileLayer | null>(null);
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });

  const [map, setMap] = useState<L.Map | null>(null);
  const [pane, setPane] = useState<HTMLElement | null>(null);
  const [viewTick, setViewTick] = useState(0);
  const [tileState, setTileState] = useState<"loading" | "ok" | "error">("loading");
  const [here, setHere] = useState<Here>({ position: DEMO_LOCATION, source: "demo" });
  const hereRef = useRef(here);
  useLayoutEffect(() => {
    hereRef.current = here;
  });
  const [loc, setLoc] = useState<LocState>(null);

  /** Set right before a camera call we make; a move with it unset is the user's. */
  const programmatic = useRef(false);
  /** True while one of our animated camera moves runs (user input stops it). */
  const animating = useRef(false);
  const tileErrors = useRef(0);
  const mounted = useRef(false);

  /* ------------------------------------------------------------ camera (stable; reads refs) */
  const camera = useMemo(() => {
    const insetsFor = (m: L.Map, extra: Insets): Insets => {
      const size = m.getSize();
      return fitInsetsToSize(addInsets(normalizeInsets(latest.current.padding), extra), size.x, size.y);
    };
    /** Leaflet fires `movestart` synchronously inside these calls, so the flag is scoped to them. */
    const asSource = (program: boolean, run: () => void) => {
      programmatic.current = program;
      try {
        run();
      } finally {
        programmatic.current = false;
      }
    };
    const flyTo = (center: LatLng, zoom?: number, user = false) => {
      const m = mapRef.current;
      if (!m) return;
      const z = clampZoom(zoom ?? m.getZoom(), MIN_ZOOM, TILE.maxZoom);
      const shift = paddedCenterShift(insetsFor(m, normalizeInsets(0)));
      const target = m.unproject(m.project(toLatLng(center), z).add([shift.x, shift.y]), z);
      if (m.getZoom() === z && m.getCenter().distanceTo(target) < 1) return;
      asSource(!user, () => {
        if (reducedMotion()) {
          m.setView(target, z, { animate: false });
        } else {
          animating.current = true;
          m.flyTo(target, z, { duration: FLY_SECONDS });
        }
      });
    };
    const fitBounds = (points: readonly LatLng[], padding?: Partial<Insets> | number, user = false) => {
      const m = mapRef.current;
      const b = boundsOfPoints(points);
      if (!m || !b) return;
      const e = ensureMinSpan(b, 0.004);
      const ins = insetsFor(m, normalizeInsets(padding ?? 32));
      const lb = L.latLngBounds([e.south, e.west], [e.north, e.east]);
      const opts = {
        paddingTopLeft: L.point(ins.left, ins.top),
        paddingBottomRight: L.point(ins.right, ins.bottom),
        maxZoom: 17,
      };
      asSource(!user, () => {
        if (reducedMotion()) {
          m.fitBounds(lb, { ...opts, animate: false });
        } else {
          animating.current = true;
          m.flyToBounds(lb, { ...opts, duration: FLY_SECONDS });
        }
      });
    };
    const handle: GeoMapHandle = {
      flyTo: (center, zoom) => flyTo(center, zoom),
      fitBounds: (points, padding) => fitBounds(points, padding),
      recenter: () => flyTo(hereRef.current.position, Math.max(DEFAULT_ZOOM, mapRef.current?.getZoom() ?? 0)),
      getBounds: () => (mapRef.current ? boundsOf(mapRef.current) : null),
      getCamera: () => (mapRef.current ? cameraOf(mapRef.current) : null),
      invalidateSize: () => asSource(true, () => mapRef.current?.invalidateSize({ animate: false })),
    };
    return { asSource, flyTo, fitBounds, handle };
  }, []);

  useImperativeHandle(props.handleRef, () => camera.handle, [camera]);

  /* ------------------------------------------------------------ one Leaflet instance per mount */
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    mounted.current = true;
    const p = latest.current;
    const remembered = p.persistKey ? cameraMemory.get(p.persistKey) : undefined;
    const start = remembered ?? { center: p.center ?? DEMO_LOCATION, zoom: p.zoom ?? DEFAULT_ZOOM };
    const still = reducedMotion();

    const m = L.map(el, {
      center: toLatLng(start.center),
      zoom: clampZoom(start.zoom, MIN_ZOOM, TILE.maxZoom),
      minZoom: MIN_ZOOM,
      maxZoom: TILE.maxZoom,
      zoomControl: false,
      attributionControl: false, // rendered by React below, always visible
      zoomAnimation: !still,
      fadeAnimation: !still,
      markerZoomAnimation: !still,
      inertia: !still,
    });
    m.getContainer().classList.add("ml-geo-map");

    // Tiles: provider defaults, small keepBuffer, no prefetch beyond what Leaflet shows.
    const tiles = L.tileLayer(TILE.url, { maxZoom: TILE.maxZoom, keepBuffer: 1, updateWhenIdle: true });
    tiles.on("tileload", () => setTileState((s) => (s === "loading" ? "ok" : s)));
    tiles.on("tileerror", () => {
      tileErrors.current += 1;
      if (tileErrors.current >= TILE_ERROR_THRESHOLD) setTileState("error");
    });
    tiles.on("load", () => setTileState(tileErrors.current > 0 ? "error" : "ok"));
    tiles.addTo(m);
    tilesRef.current = tiles;

    const pins = m.createPane("ml-geo-pins");
    pins.classList.add("ml-geo-pins", "leaflet-zoom-hide");
    pins.style.zIndex = "650";
    L.DomEvent.disableClickPropagation(pins);

    let moveStarted = false;
    let moveByUser = false;
    m.on("movestart", () => {
      moveStarted = true;
      moveByUser = !programmatic.current;
      programmatic.current = false;
    });
    m.on("moveend", () => {
      animating.current = false;
      setViewTick((v) => v + 1);
      if (!moveStarted) return;
      moveStarted = false;
      const cam = cameraOf(m);
      const key = latest.current.persistKey;
      if (key) cameraMemory.set(key, cam);
      latest.current.onMoveEnd?.({ ...cam, bounds: boundsOf(m), userInitiated: moveByUser });
    });
    m.on("zoomend viewreset", () => setViewTick((v) => v + 1));

    // Any user input takes control: stop our animation, and the next move is the user's.
    const takeControl = () => {
      programmatic.current = false;
      if (animating.current) {
        animating.current = false;
        m.stop();
      }
    };
    const inputs = ["pointerdown", "wheel", "touchstart", "keydown"] as const;
    for (const type of inputs) el.addEventListener(type, takeControl, { passive: true });

    mapRef.current = m;
    setMap(m);
    setPane(pins);
    latest.current.onReady?.(camera.handle);

    return () => {
      mounted.current = false;
      for (const type of inputs) el.removeEventListener(type, takeControl);
      m.off();
      tiles.off();
      m.remove();
      mapRef.current = null;
      tilesRef.current = null;
    };
  }, [camera]);

  /* ------------------------------------------------------------ resize, rotation, hide/show */
  useEffect(() => {
    if (!map) return;
    const el = map.getContainer();
    let raf = 0;
    let hidden: GeoCamera | null = null;
    const check = () => {
      raf = 0;
      if (el.clientWidth === 0 || el.clientHeight === 0) {
        hidden ??= cameraOf(map);
        return;
      }
      const restore = hidden;
      hidden = null;
      camera.asSource(true, () => {
        map.invalidateSize({ animate: false });
        if (restore) map.setView(toLatLng(restore.center), restore.zoom, { animate: false });
      });
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    ro?.observe(el);
    window.addEventListener("orientationchange", schedule);
    return () => {
      ro?.disconnect();
      window.removeEventListener("orientationchange", schedule);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [map, camera]);

  /* ------------------------------------------------------------ rings and zones (Leaflet paths) */
  const shapesKey = JSON.stringify({ c: props.circles ?? [], z: props.zones ?? [] });
  useEffect(() => {
    if (!map) return;
    const { c, z } = JSON.parse(shapesKey) as {
      c: NonNullable<GeoMapProps["circles"]>;
      z: NonNullable<GeoMapProps["zones"]>;
    };
    const group = L.layerGroup().addTo(map);
    for (const zone of z) {
      const opts = { className: "ml-geo-zone", interactive: false };
      if (zone.polygon && zone.polygon.length >= 3) L.polygon(zone.polygon.map(toLatLng), opts).addTo(group);
      else L.circle(toLatLng(zone.center), { ...opts, radius: zone.radiusM ?? 600 }).addTo(group);
    }
    for (const ring of c) {
      L.circle(toLatLng(ring.center), {
        className: "ml-geo-ring",
        interactive: false,
        radius: ring.radiusM,
      }).addTo(group);
      // Calm "active search" cue: one ring that grows from the centre to the edge and fades.
      // Static (hidden) under reduced motion via geo-map.css.
      if (ring.pulse)
        L.circle(toLatLng(ring.center), {
          className: "ml-geo-pulse",
          interactive: false,
          radius: ring.radiusM,
        }).addTo(group);
    }
    return () => {
      group.remove();
    };
  }, [map, shapesKey]);

  /* ------------------------------------------------------------ markers + clusters */
  const markers = props.markers;
  const selectedId = props.selectedId ?? null;
  const clusterOn = props.cluster !== false;
  const byId = useMemo(() => new Map((markers ?? []).map((mk) => [mk.id, mk])), [markers]);
  const index = useMemo(
    () =>
      createClusterIndex(
        (markers ?? [])
          .filter((mk) => clusterOn && mk.clusterable !== false && mk.id !== selectedId)
          .map((mk) => ({ id: mk.id, position: mk.position })),
      ),
    [markers, selectedId, clusterOn],
  );

  let layer: ReactNode = null;
  if (map && pane) {
    void viewTick; // positions depend on the current view
    const zoom = map.getZoom();
    const padded = map.getBounds().pad(0.25);
    const view: GeoBounds = {
      south: padded.getSouth(),
      west: padded.getWest(),
      north: padded.getNorth(),
      east: padded.getEast(),
    };
    const at = (p: LatLng) => map.latLngToLayerPoint(toLatLng(p));
    const items: ClusterItem[] = clusterOn ? index.items(view, zoom) : [];
    const loose = (markers ?? []).filter(
      (mk) => !clusterOn || mk.clusterable === false || mk.id === selectedId,
    );
    const children: ReactNode[] = [];

    for (const zone of props.zones ?? []) {
      const pt = at(zone.center);
      children.push(
        <div key={`zone-${zone.id}`} className="ml-geo-item ml-geo-label" style={place(pt, 1)}>
          <span
            role="img"
            aria-label={t("geoMap.zone", { label: zone.label })}
            className="shadow-ml-1 t-m-caption-strong block -translate-x-1/2 -translate-y-1/2 rounded-(--ml-radius-xs) bg-(--ml-bg-base) px-[6px] py-[3px] whitespace-nowrap text-(--ml-text-primary)"
          >
            {zone.label}
          </span>
        </div>,
      );
    }
    // Ring labels sit on the ring's north edge; when that edge is hidden behind a top overlay
    // (padding.top) or off-screen while the centre is visible, slide the label down to stay legible.
    // The location chip occupies the first ~40 px below the inset when it is shown.
    const minLabelY = normalizeInsets(props.padding).top + (props.showLocation !== false ? 56 : 20);
    for (const ring of props.circles ?? []) {
      if (!ring.label) continue;
      const north = map.latLngToContainerPoint(toLatLng(offsetNorth(ring.center, ring.radiusM)));
      const centre = map.latLngToContainerPoint(toLatLng(ring.center));
      if (north.y < minLabelY && centre.y > minLabelY + 24) north.y = minLabelY;
      const pt = map.containerPointToLayerPoint(north);
      children.push(
        <div key={`ring-${ring.id}`} className="ml-geo-item ml-geo-label" style={place(pt, 2)}>
          <span
            role="img"
            aria-label={t("geoMap.ring", { label: ring.label })}
            className="t-m-caption-strong block -translate-x-1/2 -translate-y-1/2 rounded-(--ml-radius-xs) border border-(--ml-border-brand) bg-(--ml-bg-base) px-[6px] py-(--ml-space-2) whitespace-nowrap text-(--ml-text-brand-strong)"
          >
            {ring.label}
          </span>
        </div>,
      );
    }
    if (props.showLocation !== false) {
      const pt = at(here.position);
      children.push(
        <div key="here" className="ml-geo-item ml-geo-label" style={place(pt, 3)}>
          <MapPin
            type="user"
            accessibleName={here.source === "demo" ? t("geoMap.demoLocationPin") : t("geoMap.deviceLocation")}
            className="-translate-x-1/2 -translate-y-1/2"
          />
        </div>,
      );
    }
    for (const item of items) {
      if (item.kind === "cluster") {
        const pt = at(item.position);
        children.push(
          <div key={`cluster-${item.ids[0]}-${item.count}`} className="ml-geo-item" style={place(pt, 4)}>
            <button
              type="button"
              data-geo-cluster={item.count}
              aria-label={t("geoMap.cluster", { count: item.count })}
              title={t("geoMap.cluster", { count: item.count })}
              onClick={() => {
                // Expand: fit the cluster's members (or zoom past the split level).
                const pts = item.ids.flatMap((id) => {
                  const mk = byId.get(id);
                  return mk ? [mk.position] : [];
                });
                if (pts.length > 1) camera.fitBounds(pts, 48, true);
                else {
                  const z = Math.min(index.expansionZoom(item.clusterId), TILE.maxZoom);
                  camera.flyTo(item.position, Math.max(z, map.getZoom() + 1), true);
                }
              }}
              className="shadow-ml-2 t-m-label-strong flex size-[44px] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-(--ml-radius-full) border-2 border-(--ml-bg-base) bg-(--ml-bg-inverse) text-(--ml-text-on-brand) md:size-[40px]"
            >
              {item.count}
            </button>
          </div>,
        );
      } else {
        const mk = byId.get(item.id);
        if (mk) children.push(renderPin(mk, false, at(mk.position)));
      }
    }
    const visible = (p: LatLng) =>
      p.lat >= view.south && p.lat <= view.north && p.lng >= view.west && p.lng <= view.east;
    for (const mk of loose) {
      if (mk.id !== selectedId && visible(mk.position)) children.push(renderPin(mk, false, at(mk.position)));
    }
    const sel = selectedId ? byId.get(selectedId) : undefined;
    if (sel) children.push(renderPin(sel, true, at(sel.position)));
    layer = createPortal(children, pane);
  }

  function renderPin(mk: GeoMarker, selected: boolean, pt: L.Point) {
    const tag = mk.pin === "full" || mk.pin === "partial" || mk.pin === "unavailable";
    const centred = !tag;
    return (
      <div key={`pin-${mk.id}`} className="ml-geo-item" style={place(pt, selected ? 20 : mk.muted ? 5 : 10)}>
        <MapPin
          type={selected && tag ? "selected" : mk.pin}
          label={selected ? (mk.selectedLabel ?? mk.label) : mk.label}
          accessibleName={mk.accessibleName}
          aria-pressed={selected}
          data-geo-marker={mk.id}
          onClick={() => latest.current.onSelect?.(mk.id)}
          className={cx(
            centred ? "-translate-x-1/2 -translate-y-1/2" : "-translate-x-1/2 -translate-y-full",
            mk.muted && !selected && "opacity-55",
            selected && centred && "rounded-(--ml-radius-xs) ring-3 ring-(--ml-border-brand)",
          )}
        />
      </div>
    );
  }

  /* ------------------------------------------------------------ use my location (explicit only) */
  const locate = () => {
    const done = (status: LocateStatus, fix?: LatLng) => {
      if (!mounted.current) return;
      setLoc(status);
      const next: Here =
        status === "ok" && fix
          ? { position: fix, source: "device" }
          : { position: DEMO_LOCATION, source: "demo" };
      setHere(next);
      hereRef.current = next;
      if (status === "ok" && fix) camera.flyTo(fix, DEFAULT_ZOOM);
      latest.current.onLocate?.({ status, ...next });
    };
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      done("unsupported");
      return;
    }
    setLoc("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const fix = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        done(classifyFix(fix), fix);
      },
      (err) => done(classifyGeoError(err?.code)),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 0 },
    );
  };

  const retryTiles = () => {
    tileErrors.current = 0;
    setTileState("loading");
    tilesRef.current?.redraw();
  };

  /* ------------------------------------------------------------ overlays */
  const insets = normalizeInsets(props.padding);
  const controls =
    props.controls === false
      ? null
      : { zoom: true, fit: true, recenter: true, locate: true, ...props.controls };
  const attributionBottom = (props.attributionOffset ?? insets.bottom) + 4;
  const fitPoints = (markers ?? []).map((mk) => mk.position);
  const locBusy = loc === "locating";

  return (
    <div className="absolute inset-0" data-map-ready={map ? "true" : "false"} data-tiles={tileState}>
      <div ref={containerRef} className="absolute inset-0" />
      {layer}

      {/* Location chip + inline feedback (top-left). */}
      <div
        className="pointer-events-none absolute left-(--ml-space-8) z-[1100] flex max-w-[calc(100%-72px)] flex-col items-start gap-(--ml-space-8)"
        style={{ top: insets.top + 8 }}
      >
        {props.showLocation !== false && (
          <span className="shadow-ml-1 t-m-caption-strong rounded-(--ml-radius-xs) bg-(--ml-bg-base) px-(--ml-space-8) py-(--ml-space-4) text-(--ml-text-secondary)">
            {here.source === "demo" ? t("geoMap.demoLocation") : t("geoMap.deviceLocation")}
          </span>
        )}
        <div role="status" aria-live="polite" className="pointer-events-auto">
          {loc && (
            <div
              data-geo-locate={loc}
              className={cx(
                "shadow-ml-2 t-m-caption flex items-start gap-(--ml-space-8) rounded-(--ml-radius-sm) border px-(--ml-space-12) py-(--ml-space-8)",
                loc === "ok" || loc === "locating"
                  ? "border-(--ml-status-info-border) bg-(--ml-status-info-bg) text-(--ml-status-info-fg)"
                  : "border-(--ml-status-warning-border) bg-(--ml-status-warning-bg) text-(--ml-status-warning-fg)",
              )}
            >
              <span className="min-w-0 flex-1">
                {loc === "locating" ? t("geoMap.locating") : t(LOC_MESSAGE[loc])}
              </span>
              {loc !== "locating" && (
                <button
                  type="button"
                  aria-label={t("geoMap.dismiss")}
                  title={t("geoMap.dismiss")}
                  onClick={() => setLoc(null)}
                  className="-m-(--ml-space-8) flex size-[36px] shrink-0 cursor-pointer items-center justify-center"
                >
                  <Icon name="close" size={16} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Search this area (consumer-controlled). */}
      {props.searchArea?.visible && (
        <div className="absolute inset-x-0 z-[1100] flex justify-center" style={{ top: insets.top + 8 }}>
          <button
            type="button"
            onClick={props.searchArea.onClick}
            className="shadow-ml-2 t-m-label-strong flex h-[44px] cursor-pointer items-center gap-(--ml-space-8) rounded-(--ml-radius-full) border border-(--ml-border-brand) bg-(--ml-bg-base) px-(--ml-space-16) text-(--ml-text-brand-strong) hover:bg-(--ml-bg-subtle) md:h-[40px]"
          >
            <Icon name="search" size={18} />
            {t("geoMap.searchArea")}
          </button>
        </div>
      )}

      {/* Controls (top-right). */}
      {controls && (
        <div
          role="group"
          aria-label={t("geoMap.controls")}
          className="absolute right-(--ml-space-8) z-[1100] flex flex-col gap-(--ml-space-8)"
          style={{ top: insets.top + 8 }}
        >
          {controls.zoom && (
            <ControlStack>
              <ControlButton icon="plus" label={t("geoMap.zoomIn")} onClick={() => map?.zoomIn()} />
              <ControlButton icon="minus" label={t("geoMap.zoomOut")} onClick={() => map?.zoomOut()} />
            </ControlStack>
          )}
          <ControlStack>
            {controls.fit && fitPoints.length > 0 && (
              <ControlButton icon="map" label={t("geoMap.fit")} onClick={() => camera.fitBounds(fitPoints)} />
            )}
            {controls.recenter && (
              <ControlButton
                icon="recenter"
                label={here.source === "demo" ? t("geoMap.recenterDemo") : t("geoMap.recenterDevice")}
                onClick={() => camera.handle.recenter()}
              />
            )}
            {controls.locate && (
              <ControlButton
                icon="user-location"
                label={t("geoMap.locate")}
                onClick={locate}
                disabled={locBusy}
                aria-busy={locBusy}
              />
            )}
          </ControlStack>
        </div>
      )}

      {/* Tile loading / error (non-blocking, bottom-centre above the attribution). */}
      {tileState !== "ok" && (
        <div
          className="pointer-events-none absolute inset-x-0 z-[1100] flex justify-center px-(--ml-space-8)"
          style={{ bottom: attributionBottom + 32 }}
        >
          {tileState === "loading" ? (
            <span
              role="status"
              className="shadow-ml-1 t-m-caption rounded-(--ml-radius-full) bg-(--ml-bg-base) px-(--ml-space-12) py-(--ml-space-4) text-(--ml-text-secondary)"
            >
              {t("geoMap.loading")}
            </span>
          ) : (
            <div
              role="alert"
              data-geo-tile-error
              className="shadow-ml-2 t-m-caption pointer-events-auto flex items-center gap-(--ml-space-12) rounded-(--ml-radius-sm) border border-(--ml-status-warning-border) bg-(--ml-status-warning-bg) py-(--ml-space-4) pr-(--ml-space-4) pl-(--ml-space-12) text-(--ml-status-warning-fg)"
            >
              <Icon name="alert" size={16} />
              <span>{t("geoMap.tileError")}</span>
              <button
                type="button"
                onClick={retryTiles}
                className="t-m-label-strong flex h-[44px] cursor-pointer items-center gap-(--ml-space-4) rounded-(--ml-radius-sm) px-(--ml-space-12) text-(--ml-text-primary) hover:bg-(--ml-bg-base) md:h-[36px]"
              >
                <Icon name="refresh" size={16} />
                {t("geoMap.retry")}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Attribution: always visible, linked, lifted above sheets via attributionOffset. */}
      <div
        className="absolute left-(--ml-space-8) z-[1200] inline-flex max-w-[calc(100%-16px)] gap-(--ml-space-4) rounded-(--ml-radius-xs) bg-(--ml-bg-base)/90 px-[6px] py-(--ml-space-2)"
        style={{ bottom: attributionBottom }}
        data-geo-attribution
      >
        {TILE.providerAttribution && (
          <span className="t-m-caption truncate text-(--ml-text-secondary)">
            {TILE.providerAttribution} ·
          </span>
        )}
        <a
          href={OSM_COPYRIGHT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="t-m-caption whitespace-nowrap text-(--ml-text-secondary) no-underline hover:underline"
        >
          © OpenStreetMap contributors
        </a>
      </div>
    </div>
  );
}

function place(pt: L.Point, z: number) {
  return { transform: `translate3d(${Math.round(pt.x)}px, ${Math.round(pt.y)}px, 0)`, zIndex: z };
}

function ControlStack({ children }: { children: ReactNode }) {
  return (
    <div className="shadow-ml-2 flex flex-col overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-default) bg-(--ml-bg-base) [&>*+*]:border-t [&>*+*]:border-(--ml-border-default)">
      {children}
    </div>
  );
}

function ControlButton({
  icon,
  label,
  onClick,
  disabled,
  ...rest
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  "aria-busy"?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex size-[44px] cursor-pointer items-center justify-center text-(--ml-icon-primary) hover:bg-(--ml-bg-subtle) disabled:cursor-progress disabled:text-(--ml-icon-disabled) md:size-[40px]"
      {...rest}
    >
      <Icon name={icon} size={20} />
    </button>
  );
}
